import { main } from "./install.ts";

export function cliMain(argv: readonly string[] = process.argv): number {
  return main(argv.slice(2));
}

const entry = process.argv[1];
if (entry?.endsWith("install-cli.ts")) process.exit(cliMain());
