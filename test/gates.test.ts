import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { run, runOrThrow } from "../src/exec.ts";
import { cliMain } from "../src/install-cli.ts";
import { buildAdapters, runAdapterCli, syncAdapters } from "../tools/build-adapters.ts";
import { evaluateCoverage, runCoverageCli } from "../tools/coverage.ts";
import { checkForbiddenSources, checkProseComments, runGatesCli, runStage } from "../tools/gates.ts";
import { assertAsset, zipEntry } from "../tools/provision.ts";
import strykerConfig, { FastestFirst } from "../tools/vitest.config.stryker.ts";
import vitestConfig from "../tools/vitest.config.ts";

describe("gates and exec", () => {
  it("accepts the repository source and comment policy", () => {
    expect(() => checkForbiddenSources()).not.toThrow();
    expect(() => checkProseComments()).not.toThrow();
    expect(() => runStage("comments")).not.toThrow();
  });

  it("rejects forbidden sources, prose comments, and unknown stages", () => {
    const root = mkdtempSync(join(tmpdir(), "persist-gates-"));
    try {
      mkdirSync(join(root, "src"));
      writeFileSync(join(root, "src", "bad.js"), "export {}\n");
      expect(() => checkForbiddenSources(root)).toThrow(/Forbidden/);
      rmSync(join(root, "src", "bad.js"));
      writeFileSync(join(root, "src", "note.ts"), "// prose\nexport const n = 1;\n");
      expect(() => checkProseComments(root)).toThrow(/Prose comment/);
      writeFileSync(join(root, "src", "note.ts"), '/// <reference types="node" />\nexport const n = 1;\n');
      expect(() => checkProseComments(root)).not.toThrow();
      writeFileSync(join(root, "stryker-setup-1.js"), "export {}\n");
      writeFileSync(join(root, "src", "types.d.ts"), "// generated\nexport {};\n");
      writeFileSync(join(root, "notes.txt"), "plain\n");
      expect(() => checkForbiddenSources(root)).not.toThrow();
      expect(() => checkProseComments(root)).not.toThrow();
      mkdirSync(join(root, ".stryker-tmp"));
      writeFileSync(join(root, "src", "bad.js"), "export {}\n");
      writeFileSync(join(root, "src", "note.ts"), "// prose\n");
      expect(() => checkForbiddenSources(root)).not.toThrow();
      expect(() => checkProseComments(root)).not.toThrow();
      expect(() => runStage("nope")).toThrow(/Unknown gate stage/);
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(runGatesCli("nope")).toBe(1);
      expect(runGatesCli("comments")).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports a failing command status", () => {
    const result = run([process.execPath, "-e", "process.exit(3)"], process.cwd());
    expect(result.status).toBe(3);
  });

  it("throws when the command cannot start", () => {
    expect(() => run(["persist-mode-missing-command"], process.cwd())).toThrow();
  });

  it("runs a command that must succeed", () => {
    expect(runOrThrow([process.execPath, "-e", "process.stdout.write('ok')"], process.cwd())).toBe("ok");
    expect(() => runOrThrow([], process.cwd())).toThrow(/command/);
    const failed = run([process.execPath, "-e", "process.stderr.write('no')"], process.cwd());
    expect(failed.stderr).toBe("no");
  });

  it("reads a stored zip entry and ignores other names", () => {
    const name = Buffer.from("deno");
    const payload = Buffer.from("bin");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(0, 8);
    header.writeUInt32LE(payload.length, 18);
    header.writeUInt16LE(name.length, 26);
    const archive = Buffer.concat([header, name, payload]);
    expect(zipEntry(archive, "deno")?.data.toString()).toBe("bin");
    expect(zipEntry(archive, "other")).toBeUndefined();
    expect(zipEntry(Buffer.from("nope"), "deno")).toBeUndefined();
  });

  it("rejects tool assets that are not checksum-locked GitHub URLs", () => {
    expect(() => assertAsset({ url: "https://example.com/a", sha256: "a".repeat(64) })).toThrow(/identity/);
    expect(() =>
      assertAsset({
        url: "https://github.com/r3dlex/superman/releases/download/x/a.tar.gz",
        sha256: "a".repeat(64),
      }),
    ).toThrow(/Superman/);
    expect(() =>
      assertAsset({
        url: "https://github.com/archgate/cli/releases/download/v0.63.0/archgate-linux-x64.tar.gz",
        sha256: "cafbb67308b06df13a03c6e5409026de9694d2092de439613d5946198fad1cd1",
      }),
    ).not.toThrow();
  });
});

describe("coverage, adapters, and runner config", () => {
  it("fails coverage below the floor and passes an empty total", () => {
    const policy = JSON.stringify({
      minimum: { lines: 90, statements: 90, branches: 90, functions: 90 },
      files: ["index.ts"],
    });
    const low = JSON.stringify({
      total: {
        lines: { pct: 10, covered: 1, total: 10 },
        statements: { pct: 10, covered: 1, total: 10 },
        branches: { pct: 10, covered: 1, total: 10 },
        functions: { pct: 10, covered: 1, total: 10 },
      },
      "/repo/index.ts": {},
    });
    const empty = JSON.stringify({
      total: {
        lines: { pct: 100, covered: 0, total: 0 },
        statements: { pct: 100, covered: 0, total: 0 },
        branches: { pct: 100, covered: 0, total: 0 },
        functions: { pct: 100, covered: 0, total: 0 },
      },
      "index.ts": {},
    });
    expect(evaluateCoverage(low, policy).failed).toBe(true);
    expect(evaluateCoverage(empty, policy).failed).toBe(false);
    expect(evaluateCoverage(JSON.stringify({ total: JSON.parse(empty).total }), policy).failed).toBe(true);
    expect(
      evaluateCoverage(empty, JSON.stringify({ minimum: { lines: 90, statements: 90, branches: 90, functions: 90 } }))
        .failed,
    ).toBe(true);
  });

  it("builds adapters from the canonical skill and keeps them in sync", () => {
    const adapters = buildAdapters();
    expect(adapters.get("adapters/opencode/commands/persist-mode.md")).toContain("$ARGUMENTS");
    expect(syncAdapters(true)).toEqual([]);
    expect(syncAdapters(false)).toEqual([]);
    expect(runAdapterCli(true)).toBe(0);
    expect(runAdapterCli(false)).toBe(0);
    const scratch = mkdtempSync(join(tmpdir(), "persist-adapters-"));
    expect(syncAdapters(true, scratch).length).toBeGreaterThan(0);
    expect(syncAdapters(false, scratch)).toEqual([]);
    expect(syncAdapters(true, scratch)).toEqual([]);
    writeFileSync(join(scratch, "adapters", "opencode", "commands", "persist-mode.md"), "stale\n");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(runAdapterCli(true, scratch)).toBe(1);
    rmSync(scratch, { recursive: true, force: true });
    expect(() => buildAdapters("no frontmatter")).toThrow(/frontmatter/);
    expect(() => buildAdapters("---\nname: persist-mode\n---\nbody '''\n")).toThrow(/'''/);
  });

  it("loads the Vitest runner configs and orders specs", async () => {
    expect(vitestConfig).toBeDefined();
    expect(strykerConfig).toBeDefined();
    const sequencer = new FastestFirst({
      cache: {
        getTestSpecificationResult: (spec: { moduleId: string }) =>
          spec.moduleId.endsWith("a.ts") ? { duration: 10 } : undefined,
        getFileStats: (key: string) => (key.includes("a.ts") ? { size: 4 } : undefined),
      },
      config: { root: "/repo" },
    } as never);
    const specs = [
      { moduleId: "/repo/b.ts", project: { name: "p" } },
      { moduleId: "/repo/a.ts", project: { name: "p" } },
    ];
    const sorted = await sequencer.sort(specs as never);
    expect(sorted[0]?.moduleId).toContain("a.ts");
    const slow = new FastestFirst({
      cache: {
        getTestSpecificationResult: (spec: { moduleId: string }) => ({
          duration: spec.moduleId.endsWith("c.ts") ? 80 : 90,
        }),
        getFileStats: (key: string) => (key.endsWith("c.ts") ? { size: 1 } : { size: 2 }),
      },
      config: { root: "/repo" },
    } as never);
    const ordered = await slow.sort([
      { moduleId: "/repo/d.ts", project: { name: "p" } },
      { moduleId: "/repo/c.ts", project: { name: "p" } },
      { moduleId: "/repo/c.ts", project: { name: "p" } },
    ] as never);
    expect(ordered[0]?.moduleId).toContain("c.ts");
    const tied = await slow.sort([
      { moduleId: "/repo/e.ts", project: { name: "p" } },
      { moduleId: "/repo/e.ts", project: { name: "p" } },
    ] as never);
    expect(tied).toHaveLength(2);
    const byName = await slow.sort([
      { moduleId: "/repo/g.ts", project: { name: "p" } },
      { moduleId: "/repo/f.ts", project: { name: "p" } },
    ] as never);
    expect(byName[0]?.moduleId).toContain("f.ts");
  });

  it("runs the coverage and installer CLI helpers", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const dir = mkdtempSync(join(tmpdir(), "persist-coverage-"));
    const summary = join(dir, "summary.json");
    const policy = join(dir, "policy.json");
    writeFileSync(
      summary,
      JSON.stringify({
        total: {
          lines: { pct: 100, covered: 1, total: 1 },
          statements: { pct: 100, covered: 1, total: 1 },
          branches: { pct: 100, covered: 1, total: 1 },
          functions: { pct: 100, covered: 1, total: 1 },
        },
        "index.ts": {},
      }),
    );
    writeFileSync(
      policy,
      JSON.stringify({ minimum: { lines: 90, statements: 90, branches: 90, functions: 90 }, files: ["index.ts"] }),
    );
    expect(runCoverageCli(summary, policy)).toBe(0);
    writeFileSync(
      policy,
      JSON.stringify({ minimum: { lines: 100, statements: 100, branches: 100, functions: 100 }, files: ["index.ts"] }),
    );
    writeFileSync(
      summary,
      JSON.stringify({
        total: {
          lines: { pct: 50, covered: 1, total: 2 },
          statements: { pct: 50, covered: 1, total: 2 },
          branches: { pct: 50, covered: 1, total: 2 },
          functions: { pct: 50, covered: 1, total: 2 },
        },
        "index.ts": {},
      }),
    );
    expect(runCoverageCli(summary, policy)).toBe(1);
    rmSync(dir, { recursive: true, force: true });
    expect(cliMain(["node", "install-cli.ts", "--help"])).toBe(0);
  });
});
