import { describe, expect, it } from "vitest";
import { run, runOrThrow } from "../src/exec.ts";
import { checkForbiddenSources, checkProseComments, runStage } from "../tools/gates.ts";
import { zipEntry } from "../tools/provision.ts";

describe("gates and exec", () => {
  it("exposes the source and comment checks", () => {
    expect(checkForbiddenSources).toBeTypeOf("function");
    expect(checkProseComments).toBeTypeOf("function");
    expect(runStage).toBeTypeOf("function");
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
});
