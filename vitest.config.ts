import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      // All source, so files no unit test touches show up at 0% instead of vanishing.
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/server/db/migrations/**', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
