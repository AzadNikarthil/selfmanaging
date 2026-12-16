import { defineConfig, devices } from "@playwright/test";

// Uses the installed Google Chrome; Playwright gives it a fresh temporary profile each run.
export default defineConfig({
  testDir: "web",
  reporter: "list",
  use: { baseURL: "http://localhost:5173", channel: "chrome", headless: true, ...devices["Pixel 7"] },
  webServer: [
    { command: "pnpm --dir ../apps/server start", url: "http://localhost:3000/api/v1/healthz", reuseExistingServer: true, env: { NODE_ENV: "test" } },
    { command: "pnpm --dir ../apps/web dev", url: "http://localhost:5173", reuseExistingServer: true },
  ],
});
