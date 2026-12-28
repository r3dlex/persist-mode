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
      include: [
        "index.ts",
        "src/install.ts",
        "src/install-cli.ts",
        "src/exec.ts",
        "tools/gates.ts",
        "tools/provision.ts",
        "tools/coverage.ts",
        "tools/build-adapters.ts",
        "tools/workflow-scan.ts",
        "tools/vitest.config.stryker.ts",
      ],
      exclude: [],
      reporter: ["text", "json-summary"],
      reportsDirectory: ".persist-ci/coverage",
    },
  },
});
