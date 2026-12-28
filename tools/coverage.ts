const summaryPath = ".persist-ci/coverage/coverage-summary.json";
const policyPath = "coverage.json";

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
}

const policy = JSON.parse(await Deno.readTextFile(policyPath)) as {
  minimum: { lines: number; statements: number; branches: number; functions: number };
};
const summary = JSON.parse(await Deno.readTextFile(summaryPath)) as Summary;
const names = ["lines", "statements", "branches", "functions"] as const;
let failed = false;
for (const name of names) {
  const metric = summary.total[name];
  const floor = policy.minimum[name];
  const pct = metric.total === 0 ? 100 : (metric.covered / metric.total) * 100;
  console.log(`${name}: ${metric.covered}/${metric.total} (${pct.toFixed(2)}%) floor ${floor}`);
  if (pct + Number.EPSILON < floor) failed = true;
}
if (failed) Deno.exit(1);
