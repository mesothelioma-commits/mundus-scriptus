// Dev runner: rebuild main/preload on change and (re)start Electron after each build.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';

const require = createRequire(import.meta.url);
const electronPath = require('electron'); // the npm package exports the binary path
const appDir = fileURLToPath(new URL('..', import.meta.url));

let child;
let restarting = false;

function startElectron() {
  child = spawn(electronPath, ['.'], { cwd: appDir, stdio: 'inherit', env: process.env });
  child.on('exit', (code) => {
    // Closing the window ends the dev session; a restart does not.
    if (!restarting) process.exit(code ?? 0);
  });
}

async function restart() {
  if (child && child.exitCode === null) {
    restarting = true;
    await new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
    restarting = false;
  }
  startElectron();
}

await build({
  watch: ['src', '../server/src', '../core/src'],
  onSuccess: restart,
});
