// Copy the built UI into the desktop bundle so the packaged app can serve it.
import { cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const from = fileURLToPath(new URL('../../ui/dist', import.meta.url));
const to = fileURLToPath(new URL('../dist/ui', import.meta.url));

if (!existsSync(from)) {
  console.error('UI build not found. Run `pnpm --filter @wb/ui build` first.');
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log('Copied UI build into desktop/dist/ui');
