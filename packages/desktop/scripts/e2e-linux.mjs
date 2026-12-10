// Run the Electron end-to-end tests on Linux, under a virtual display (Xvfb).
// On Linux this runs them directly. Elsewhere it runs them inside Playwright's Docker image
// from a clean copy of the repository (Windows node_modules can't be used on Linux), so Docker
// must be installed and running. Extra arguments go to Playwright, e.g. `-- linux.spec.ts`.
// With --packaged it also builds the Linux packages and tests the unpacked app instead.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const desktop = path.join(repo, 'packages/desktop');
const playwrightVersion = JSON.parse(
  readFileSync(path.join(desktop, 'node_modules/@playwright/test/package.json'), 'utf8'),
).version;
const IMAGE = `mcr.microsoft.com/playwright:v${playwrightVersion}-noble`;
const pnpmSpec = JSON.parse(readFileSync(path.join(repo, 'package.json'), 'utf8')).packageManager;

const args = process.argv.slice(2).filter((a) => a !== '--');
const packaged = args.includes('--packaged');
const testArgs = args.filter((a) => a !== '--packaged');

function run(cmd, cmdArgs, opts = {}) {
  const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: false, ...opts });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

const quoted = testArgs.map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
const exe = 'packages/desktop/release/linux-unpacked/mundus-scriptus';
const testCommand = [
  packaged ? 'pnpm --filter @wb/desktop dist:linux --dir' : '',
  `${packaged ? `WB_E2E_EXE="$PWD/${exe}" ` : ''}xvfb-run -a pnpm --filter @wb/desktop exec playwright test --workers=1 ${quoted}`,
]
  .filter(Boolean)
  .join('\n');

if (process.platform === 'linux') {
  run('pnpm', ['build'], { cwd: repo });
  run('bash', ['-c', testCommand], { cwd: repo });
} else {
  const script = [
    'set -e',
    'mkdir -p /build',
    'tar -C /src --exclude=node_modules --exclude=dist --exclude=release --exclude=test-results --exclude=.git -cf - . | tar -C /build -xf -',
    'cd /build',
    // This image's Node has no corepack: install the pnpm the repository names.
    `npm install -g --silent ${pnpmSpec}`,
    'CI=true pnpm install --frozen-lockfile',
    'pnpm build',
    // Electron refuses to run as root with its sandbox on, so test as the image's own user.
    'chown -R pwuser:pwuser /build',
    `runuser -u pwuser -- bash -c '${testCommand.replace(/'/g, `'\\''`)}'`,
  ].join('\n');
  run('docker', [
    'run',
    '--rm',
    '--ipc=host',
    '-v',
    `${repo}:/src:ro`,
    IMAGE,
    'bash',
    '-c',
    script,
  ]);
}
