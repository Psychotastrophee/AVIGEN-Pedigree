import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Only the TypeScript sources: compiled copies in dist/ are not tests.
    include: ['src/**/*.test.ts'],
    // The opt-in integration suites share one Postgres test database and its
    // rate-limit counters, so test files run one after another.
    fileParallelism: false,
  },
});
