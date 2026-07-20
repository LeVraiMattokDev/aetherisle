import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Vite config. The `@aether/shared` alias points straight at the workspace
 * source so the client and server always share one copy of the game rules —
 * no build step, and edits to shared reflect instantly in dev.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@aether/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
