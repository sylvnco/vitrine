import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end test of the demo (`pnpm e2e`). It starts its own demo server on port 3100,
 * with its own build folder so it doesn't clobber a running `next dev`. Set E2E_URL to
 * test a server that is already running, and CHROMIUM_PATH to use a local Chromium.
 *
 * In CI it runs in Google Chrome (`channel: "chrome"`): the clip check decodes the demo's
 * H.264 mp4s in the browser, a proprietary codec Playwright's own Chromium build may
 * not ship. A clip that can't be decoded reads "Clip not checked",
 * which the test would (rightly) fail on.
 */
const PORT = 3100;
const external = process.env.E2E_URL;
const browser = process.env.CHROMIUM_PATH
  ? { launchOptions: { executablePath: process.env.CHROMIUM_PATH } }
  : process.env.CI
    ? { channel: "chrome" }
    : {};

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        ...browser,
      },
    },
  ],
  webServer: external
    ? undefined
    : {
        command: `pnpm exec next dev --port ${PORT}`,
        url: `http://localhost:${PORT}`,
        env: { VITRINE_MOCK: "1", NEXT_DIST_DIR: ".next-e2e" },
        timeout: 180_000,
        reuseExistingServer: !process.env.CI,
      },
});
