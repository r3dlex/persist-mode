import { existsSync, lstatSync, mkdtempSync, readlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { run } from "../src/exec.ts";
import { main } from "../src/install.ts";

const homes: string[] = [];

afterEach(() => {
  for (const home of homes) rmSync(home, { recursive: true, force: true });
  homes.length = 0;
  delete process.env.HOME;
  delete process.env.USERPROFILE;
  delete process.env.PERSIST_MODE_ROOT;
  vi.restoreAllMocks();
});

function tempHome(): string {
  const home = mkdtempSync(join(tmpdir(), "persist-install-"));
  homes.push(home);
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  return home;
}

describe("installer", () => {
  it("prints help and the tool list", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(main(["--help"])).toBe(0);
    expect(main(["-h"])).toBe(0);
    expect(main(["--list"])).toBe(0);
    expect(log.mock.calls.flat().join("\n")).toContain("--tool NAME");
  });

  it("rejects unknown options and tools", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(main(["--nope"])).toBe(2);
    expect(main(["--tool"])).toBe(2);
    tempHome();
    expect(main(["--tool", "nope"])).toBe(2);
    expect(error.mock.calls.flat().join("\n")).toContain("Unknown");
    expect(error.mock.calls.flat().join("\n")).toContain("--tool needs a value");
  });

  it("installs the default tools, then uninstalls them", () => {
    const home = tempHome();
    expect(main([])).toBe(0);
    expect(existsSync(join(home, ".claude", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(existsSync(join(home, ".agents", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(main(["--uninstall"])).toBe(0);
    expect(existsSync(join(home, ".claude", "skills", "persist-mode"))).toBe(false);
    expect(existsSync(join(home, ".agents", "skills", "persist-mode"))).toBe(false);
  });

  it("installs every tool, including command adapters", () => {
    const home = tempHome();
    expect(main(["--all"])).toBe(0);
    expect(existsSync(join(home, ".config", "opencode", "commands", "persist-mode.md"))).toBe(true);
    expect(existsSync(join(home, ".gemini", "commands", "persist-mode.toml"))).toBe(true);
    expect(existsSync(join(home, ".cursor", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(existsSync(join(home, ".copilot", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(existsSync(join(home, ".gemini", "config", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(existsSync(join(home, ".gemini", "antigravity-cli", "skills", "persist-mode", "SKILL.md"))).toBe(true);
  });

  it("replaces an existing install and dry-runs uninstall", () => {
    const home = tempHome();
    expect(main(["--tool", "claude"])).toBe(0);
    expect(main(["--tool", "claude"])).toBe(0);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(main(["--tool", "claude", "--uninstall", "--dry-run"])).toBe(0);
    expect(log.mock.calls.flat().join("\n")).toContain("+ rm");
    expect(existsSync(join(home, ".claude", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(main(["--tool", "claude", "--uninstall"])).toBe(0);
    expect(main(["--tool", "claude", "--uninstall"])).toBe(0);
  });

  it("symlinks the skill and honors dry-run", () => {
    const home = tempHome();
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(main(["--tool", "claude", "--dry-run"])).toBe(0);
    expect(log.mock.calls.flat().join("\n")).toContain("+ install");
    expect(existsSync(join(home, ".claude", "skills", "persist-mode"))).toBe(false);
    expect(main(["--tool=claude", "--symlink"])).toBe(0);
    const dest = join(home, ".claude", "skills", "persist-mode");
    expect(lstatSync(dest).isSymbolicLink()).toBe(true);
    expect(readlinkSync(dest).endsWith(join("skills", "persist-mode"))).toBe(true);
    expect(main(["--tool", "agents,codex"])).toBe(0);
    expect(existsSync(join(home, ".agents", "skills", "persist-mode", "SKILL.md"))).toBe(true);
  });

  it("runs a command without a shell", () => {
    const result = run([process.execPath, "-e", "process.stdout.write('ok')"], process.cwd());
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("ok");
  });

  it("rejects an empty argv", () => {
    expect(() => run([], process.cwd())).toThrow(/command/);
  });

  it("uses HOME when USERPROFILE is unset and reports a missing skill", () => {
    const home = tempHome();
    delete process.env.USERPROFILE;
    expect(main(["--tool", "claude"])).toBe(0);
    expect(existsSync(join(home, ".claude", "skills", "persist-mode", "SKILL.md"))).toBe(true);
    process.env.PERSIST_MODE_ROOT = home;
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(main(["--tool", "claude"])).toBe(1);
    expect(error.mock.calls.flat().join("\n")).toContain("Cannot find");
  });

  it("runs the CLI entry", () => {
    const result = run([process.execPath, "src/install-cli.ts", "--help"], process.cwd());
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("--tool NAME");
  });
});
