import { defineConfig } from 'tsup';

// The headless host (src/cli.ts) as one CommonJS file with every dependency inlined, so it
// runs with plain Node (22.5 or later, for node:sqlite) and no node_modules.
export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: ['cjs'],
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  // `node:sqlite` only exists with its prefix, so never strip `node:`.
  removeNodeProtocol: false,
  noExternal: [/.*/],
});
