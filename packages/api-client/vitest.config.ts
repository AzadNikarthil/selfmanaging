import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/schema.d.ts", "src/index.ts"],
      // raise as tests grow, never lower
      thresholds: { lines: 95, branches: 85, functions: 85, statements: 93 },
    },
  },
});
