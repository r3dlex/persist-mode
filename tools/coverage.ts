import { readFileSync } from "node:fs";

interface Metric {
  pct: number;
  covered: number;
  total: number;
}

interface Summary {
  total: {
    lines: Metric;
    statements: Metric;
    branches: Metric;
    functions: Metric;
  };
  [file: string]: unknown;
}

export function evaluateCoverage(summaryText: string, policyText: string): { lines: string[]; failed: boolean } {
  const policy = JSON.parse(policyText) as {
    minimum: { lines: number; statements: number; branches: number; functions: number };
    files?: string[];
  };
  const summary = JSON.parse(summaryText) as Summary;
  const names = ["lines", "statements", "branches", "functions"] as const;
  const lines: string[] = [];
  let failed = false;
  for (const name of names) {
    const metric = summary.total[name];
    const floor = policy.minimum[name];
    const pct = metric.total === 0 ? 100 : (metric.covered / metric.total) * 100;
    lines.push(`${name}: ${metric.covered}/${metric.total} (${pct.toFixed(2)}%) floor ${floor}`);
    if (pct + Number.EPSILON < floor) failed = true;
  }
  const claimed = policy.files ?? [];
  if (claimed.length === 0) {
    lines.push("missing coverage file list");
    failed = true;
  }
  const reported = Object.keys(summary).filter((key) => key !== "total");
  for (const file of claimed) {
    const present = reported.some((key) => key === file || key.endsWith(`/${file}`));
    if (present) continue;
    lines.push(`missing from coverage report: ${file}`);
    failed = true;
  }
  return { lines, failed };
}

export function runCoverageCli(
  summaryPath = ".persist-ci/coverage/coverage-summary.json",
  policyPath = "coverage.json",
): number {
  const result = evaluateCoverage(readFileSync(summaryPath, "utf8"), readFileSync(policyPath, "utf8"));
  for (const line of result.lines) console.log(line);
  return result.failed ? 1 : 0;
}

const entry = process.argv[1];
if (entry?.endsWith("coverage.ts")) process.exit(runCoverageCli());
