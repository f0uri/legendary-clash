import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@legendary/contracts': fileURLToPath(new URL('./packages/contracts/src/index.ts', import.meta.url)),
      '@legendary/game-engine': fileURLToPath(new URL('./packages/game-engine/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['packages/**/*.test.ts', 'apps/api/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
