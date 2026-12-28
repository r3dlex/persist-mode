import { execFileSync, spawnSync } from "node:child_process";

export interface ExecResult {
  status: number;
  stdout: string;
  stderr: string;
}

export function run(argv: readonly string[], cwd: string): ExecResult {
  const command = argv[0];
  if (command === undefined) throw new Error("exec requires a command");
  const result = spawnSync(command, argv.slice(1), {
    cwd,
    encoding: "utf8",
    shell: false,
  });
  if (result.error) throw result.error;
  return {
    status: result.status ?? 1,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

export function runOrThrow(argv: readonly string[], cwd: string): string {
  const command = argv[0];
  if (command === undefined) throw new Error("exec requires a command");
  return execFileSync(command, argv.slice(1), { cwd, encoding: "utf8", shell: false });
}
