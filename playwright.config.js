// =============================================================================
// PLAYWRIGHT CONFIG
// =============================================================================
// Runs the tests in tests/e2e, each in its own browser with the extension
// loaded.

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30000,
  fullyParallel: true,
  workers: 6,
  reporter: "line",
  use: { screenshot: "only-on-failure" },
});
