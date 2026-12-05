import { defineConfig } from '@playwright/test';

/** README screenshots (`pnpm screenshots`), kept apart from the e2e tests. */
export default defineConfig({
  testDir: './screenshots',
  timeout: 240_000,
  reporter: 'list',
});
