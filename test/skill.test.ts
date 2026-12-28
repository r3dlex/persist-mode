import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");

describe("skill package", () => {
  it("keeps the canonical skill explicit and within budget", () => {
    const text = readFileSync(join(ROOT, "skills", "persist-mode", "SKILL.md"), "utf8");
    expect(text).toContain("disable-model-invocation: true");
    expect(text.split("\n").length).toBeLessThanOrEqual(200);
    expect(existsSync(join(ROOT, "skills", "persist-mode", "agents", "openai.yaml"))).toBe(true);
  });

  it("keeps plugin manifests and a dependency-free root package", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as Record<string, unknown>;
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.devDependencies).toBeUndefined();
    expect(pkg.main).toBe("./index.ts");
    expect(existsSync(join(ROOT, "plugin.json"))).toBe(true);
    expect(existsSync(join(ROOT, ".claude-plugin", "plugin.json"))).toBe(true);
    expect(existsSync(join(ROOT, ".codex-plugin", "plugin.json"))).toBe(true);
    expect(readdirSync(join(ROOT, "adapters")).length).toBeGreaterThan(0);
  });
});
