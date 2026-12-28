import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export default defineConfig({
  root,
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    passWithNoTests: false,
    testTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["index.ts", "src/install.ts", "src/exec.ts"],
      exclude: ["tools/coverage.ts", "tools/vitest.config.ts", "tools/vitest.config.stryker.ts"],
      reporter: ["text", "json-summary"],
      reportsDirectory: ".persist-ci/coverage",
    },
  },
});
