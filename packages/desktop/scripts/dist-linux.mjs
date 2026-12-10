// Build the Linux packages (AppImage, .deb, .rpm, .tar.gz) into packages/desktop/release.
// On Linux this runs electron-builder directly (rpm needs `rpmbuild`). Elsewhere it builds
// inside electron-builder's Docker image from a clean copy of the repository (Windows
// node_modules can't be used on Linux), so Docker must be installed and running.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..');
const IMAGE = 'electronuserland/builder:22';

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', shell: false, ...opts });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

if (process.platform === 'linux') {
  run('pnpm', ['build'], { cwd: repo });
  run('pnpm', ['--filter', '@wb/desktop', 'dist:linux'], { cwd: repo });
} else {
  const script = [
    'set -e',
    // Copy the sources without node_modules or build output, then install for Linux.
    'mkdir -p /build',
    'tar -C /src --exclude=node_modules --exclude=dist --exclude=release --exclude=test-results --exclude=.git -cf - . | tar -C /build -xf -',
    'cd /build',
    'corepack enable',
    'CI=true pnpm install --frozen-lockfile',
    'pnpm build',
    'pnpm --filter @wb/desktop dist:linux',
    'mkdir -p /src/packages/desktop/release',
    'cp packages/desktop/release/*.AppImage packages/desktop/release/*.deb packages/desktop/release/*.rpm packages/desktop/release/*.tar.gz /src/packages/desktop/release/',
    'chown -R $HOST_UID:$HOST_GID /src/packages/desktop/release 2>/dev/null || true',
  ].join('\n');
  run('docker', [
    'run',
    '--rm',
    '-v',
    `${repo}:/src`,
    '-e',
    `HOST_UID=${process.getuid?.() ?? 0}`,
    '-e',
    `HOST_GID=${process.getgid?.() ?? 0}`,
    IMAGE,
    'bash',
    '-c',
    script,
  ]);
}
console.log('Linux packages are in packages/desktop/release');
