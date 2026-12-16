import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["test/global-setup.ts"],
    env: { DATABASE_URL: "postgres://swa:swa_dev_only@127.0.0.1:54329/swa_test", NODE_ENV: "test" },
    fileParallelism: false,
  },
});
