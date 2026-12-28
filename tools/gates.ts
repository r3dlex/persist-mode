import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { run } from "../src/exec.ts";

const ROOT = join(import.meta.dirname, "..");

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === ".persist-ci" || name === ".stryker-tmp") continue;
    if (name.startsWith("stryker-setup-")) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else out.push(path);
  }
}

export class GateError extends Error {}

function fail(message: string): never {
  throw new GateError(message);
}

export function checkForbiddenSources(root = ROOT): void {
  if (existsSync(join(root, ".stryker-tmp"))) return;
  const files: string[] = [];
  walk(root, files);
  const banned = /\.(?:js|mjs|cjs|sh|py|ps1)$/u;
  for (const file of files) {
    const rel = relative(root, file);
    if (banned.test(rel)) fail(`Forbidden source file: ${rel}`);
  }
}

export function checkProseComments(root = ROOT): void {
  if (existsSync(join(root, ".stryker-tmp"))) return;
  const files: string[] = [];
  walk(root, files);
  for (const file of files) {
    if (!file.endsWith(".ts") || file.endsWith(".d.ts")) continue;
    const rel = relative(root, file);
    const lines = readFileSync(file, "utf8").split(/\r?\n/u);
    lines.forEach((line, index) => {
      const trimmed = line.trim();
      if (trimmed.startsWith("///")) return;
      if (trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) {
        fail(`Prose comment at ${rel}:${index + 1}`);
      }
    });
  }
}

function step(argv: readonly string[]): void {
  const result = run(argv, ROOT);
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) fail(`${argv.join(" ")} failed with ${result.status}`);
}

export function runStage(stage: string): void {
  checkForbiddenSources();
  checkProseComments();
  if (stage === "pre-commit") {
    step(["tools/node_modules/.bin/archgate", "check", "--strict"]);
    step(["tools/node_modules/.bin/tsrs", "--noEmit"]);
    step(["tools/node_modules/.bin/biome", "ci"]);
    step(["tools/node_modules/.bin/vitest", "run", "--config", "tools/vitest.config.ts"]);
    step(["tools/node_modules/.bin/knip"]);
  } else if (stage !== "comments") {
    fail(`Unknown gate stage: ${stage}`);
  }
}

export function runGatesCli(stage: string): number {
  try {
    runStage(stage);
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

const entry = process.argv[1];
if (entry?.endsWith("gates.ts")) process.exit(runGatesCli(process.argv[2] ?? "comments"));
