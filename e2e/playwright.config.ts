import { defineConfig, devices } from "@playwright/test";

// Uses the installed Google Chrome; Playwright gives it a fresh temporary profile each run.
export default defineConfig({
  testDir: "web",
  reporter: "list",
  use: { baseURL: "http://localhost:5173", channel: "chrome", headless: true },
  // every test on a phone-sized screen and on a desktop screen
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], channel: "chrome" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
  ],
  webServer: [
    { command: "pnpm --dir ../apps/server start", url: "http://localhost:3000/api/v1/healthz", reuseExistingServer: true, env: { NODE_ENV: "test" } },
    { command: "pnpm --dir ../apps/web dev", url: "http://localhost:5173", reuseExistingServer: true },
  ],
});
