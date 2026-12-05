import { defineConfig } from 'tsup';

// Bundle the main process (with @wb/server and @wb/core inlined) and the preload script
// into single CommonJS files, so the packaged app ships no node_modules.
export default defineConfig({
  entry: { main: 'src/main.ts', preload: 'src/preload.ts' },
  format: ['cjs'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: false,
  sourcemap: true,
  // `node:sqlite` only exists with its prefix, so never strip `node:`.
  removeNodeProtocol: false,
  external: ['electron'],
  // Inline every dependency except `electron`, which the Electron runtime provides.
  noExternal: [/^(?!electron$)/],
});
