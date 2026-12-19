import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["test/global-setup.ts"],
    env: { DATABASE_URL: "postgres://swa:swa_dev_only@127.0.0.1:54329/swa_test", NODE_ENV: "test" },
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/main.ts"],
      // the suite must not slip below this (raise it as tests grow, never lower it)
      thresholds: { lines: 95, branches: 85, functions: 95, statements: 92 },
    },
  },
});
