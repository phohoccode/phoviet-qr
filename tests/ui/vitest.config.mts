import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../../src', import.meta.url)),
      '@contracts': fileURLToPath(new URL('../../src/types/contracts/core.ts', import.meta.url)),
      'server-only': fileURLToPath(new URL('../auth/server-only-stub.ts', import.meta.url)),
    },
  },
  test: {
    include: ['tests/ui/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'tests/ui/home/public-homepage.test.ts'],
    environment: 'node',
    clearMocks: true,
  },
});
