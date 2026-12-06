import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? "4173");

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results/e2e",
  timeout: 30_000,
  fullyParallel: true,
  // CI runners provide limited CPU/GPU resources. Serial execution prevents
  // WebGL atlas work from starving independent scenario interactions.
  workers: process.env.CI ? 1 : undefined,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
  },
  webServer: {
    command: `npm run build && npm run preview -- --host 127.0.0.1 --port ${port}`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "tablet-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 }, isMobile: true },
      testMatch: /responsive-layout\.spec\.ts/,
    },
    {
      name: "compact-phone-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true },
      testMatch: /responsive-layout\.spec\.ts/,
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      testMatch: /responsive-layout\.spec\.ts/,
    },
    {
      name: "laptop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
      testMatch: /responsive-layout\.spec\.ts/,
    },
    {
      name: "wide-desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
      testMatch: /responsive-layout\.spec\.ts/,
    },
    ...(process.env.RUN_WEBKIT_E2E ? [{
      name: "mobile-safari",
      use: { ...devices["iPhone 13"] },
      testMatch: /responsive-layout\.spec\.ts/,
    }] : []),
  ],
});
