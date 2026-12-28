import { describe, expect, it, vi } from "vitest";

vi.mock("../src/exec.ts", () => ({
  run: (argv: readonly string[]) => ({
    status: argv.some((arg) => arg.includes("knip")) ? 1 : 0,
    stdout: argv.some((arg) => arg.includes("biome")) ? "" : "ok\n",
    stderr: argv.some((arg) => arg.includes("tsrs")) ? "warn\n" : "",
  }),
  runOrThrow: () => "",
}));

describe("gate stages", () => {
  it("runs the pre-commit commands and reports a failing step", async () => {
    const { runStage } = await import("../tools/gates.ts");
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    expect(() => runStage("pre-commit")).toThrow(/knip/);
  });
});
