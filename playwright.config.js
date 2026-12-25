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
  // More at once stall a desktop computer long enough to upset timed tests.
  workers: 4,
  reporter: "line",
  use: { screenshot: "only-on-failure" },
});
