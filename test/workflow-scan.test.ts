import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { proveWorkflowScan, scanWorkflow } from "../tools/workflow-scan.ts";

describe("workflow scan", () => {
  it("requires the scanner to name the workflow and reject a bad fixture", () => {
    const dir = mkdtempSync(join(tmpdir(), "persist-scan-"));
    const binary = join(dir, "fake-zizmor");
    writeFileSync(
      binary,
      '#!/usr/bin/env node\nconst target = process.argv.at(-1) ?? "";\nconsole.error("completed " + target);\nprocess.exit(target.endsWith("bad.yml") ? 14 : 0);\n',
    );
    chmodSync(binary, 0o755);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(scanWorkflow(binary, ".github/workflows/ci.yml").output).toContain("ci.yml");
    expect(proveWorkflowScan(binary)).toBe(0);
    writeFileSync(binary, '#!/usr/bin/env node\nconsole.error("no workflow");\n');
    chmodSync(binary, 0o755);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(proveWorkflowScan(binary)).toBe(1);
    writeFileSync(
      binary,
      '#!/usr/bin/env node\nconst target = process.argv.at(-1) ?? "";\nconsole.error("completed " + target);\nprocess.exit(target.endsWith("ci.yml") ? 2 : 0);\n',
    );
    chmodSync(binary, 0o755);
    expect(proveWorkflowScan(binary)).toBe(2);
    writeFileSync(
      binary,
      '#!/usr/bin/env node\nconst target = process.argv.at(-1) ?? "";\nconsole.error("completed " + target);\nprocess.exit(0);\n',
    );
    chmodSync(binary, 0o755);
    expect(proveWorkflowScan(binary)).toBe(1);
    rmSync(dir, { recursive: true, force: true });
  });
});
