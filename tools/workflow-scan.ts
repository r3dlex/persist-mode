import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../src/exec.ts";

const WORKFLOW = ".github/workflows/ci.yml";
const BAD_WORKFLOW = [
  "name: bad",
  "on: pull_request_target",
  "permissions: write-all",
  "jobs:",
  "  pwn:",
  "    runs-on: ubuntu-latest",
  "    steps:",
  "      - uses: actions/checkout@v4",
  '      - run: echo "' + "${{" + ' github.event.pull_request.title }}"',
  "",
].join("\n");

export function scanWorkflow(binary: string, target: string): { status: number; output: string } {
  const result = run(
    [binary, "--offline", "--no-progress", "--min-severity", "high", "--format", "plain", target],
    process.cwd(),
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

export function proveWorkflowScan(binary = "zizmor"): number {
  const real = scanWorkflow(binary, WORKFLOW);
  if (!real.output.includes("ci.yml")) {
    console.error("zizmor did not report inspecting .github/workflows/ci.yml");
    return 1;
  }
  if (real.status !== 0) {
    process.stderr.write(real.output);
    return real.status;
  }
  const directory = mkdtempSync(join(tmpdir(), "persist-zizmor-"));
  const badPath = join(directory, "bad.yml");
  try {
    writeFileSync(badPath, BAD_WORKFLOW);
    const bad = scanWorkflow(binary, badPath);
    if (!bad.output.includes("bad.yml") || bad.status === 0) {
      console.error("zizmor did not reject the bad workflow fixture");
      process.stderr.write(bad.output);
      return 1;
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  console.log("zizmor inspected .github/workflows/ci.yml and rejected the bad workflow fixture");
  return 0;
}

const entry = process.argv[1];
if (entry?.endsWith("workflow-scan.ts")) process.exit(proveWorkflowScan());
