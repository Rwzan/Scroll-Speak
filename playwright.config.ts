import { defineConfig, devices } from "@playwright/test";

// Install the browser once with: npx playwright install chromium
//
// The tests run against the production build (build + start), locally and on
// CI. The tests freeze the browser clock; on the dev server Next.js streams
// the page with timers, which a frozen clock never fires. Set E2E_DEV=1 to
// point at `next dev` anyway (tests that freeze the clock will then hang).
const isCI = !!process.env.CI;
const useDev = !!process.env.E2E_DEV;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: useDev ? "npm run dev" : "npm run build && npm run start",
    url: "http://localhost:3000",
    reuseExistingServer: !isCI,
    timeout: 240_000,
  },
});
