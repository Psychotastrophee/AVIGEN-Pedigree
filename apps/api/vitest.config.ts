import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The opt-in integration suites share one SQLite test database, and SQLite
    // allows one writer at a time, so test files run one after another.
    fileParallelism: false,
  },
});
