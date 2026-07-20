import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  sourcemap: true,
  clean: true,
  // Bundle the workspace's shared package into the server output so production
  // runs a single self-contained bundle with no cross-package resolution.
  noExternal: ['@aether/shared'],
  dts: false,
});
