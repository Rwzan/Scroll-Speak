import { defineConfig, devices } from "@playwright/test";

// The production smoke test (Phase 9): read-only checks against a deployed
// site. It generates nothing, reports nothing and signs no one in.
//   SMOKE_URL=https://scroll-speak-sand.vercel.app npm run test:smoke
export default defineConfig({
  testDir: "tests/smoke",
  reporter: "list",
  retries: 1,
  use: { baseURL: process.env.SMOKE_URL ?? "https://scroll-speak-sand.vercel.app", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
});
