import { cpSync, existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILL = "persist-mode";
function packageRoot(): string {
  return process.env.PERSIST_MODE_ROOT || join(dirname(fileURLToPath(import.meta.url)), "..");
}
const ALL_TOOLS = ["claude", "agents", "codex", "opencode", "copilot", "cursor", "gemini", "antigravity"] as const;
const DEFAULT_TOOLS = ["claude", "agents"];

type Tool = (typeof ALL_TOOLS)[number];

interface Options {
  tools: string[];
  symlink: boolean;
  uninstall: boolean;
  dryRun: boolean;
  list: boolean;
  help: boolean;
}

function usage(): string {
  return [
    `Install the ${SKILL} agent skill.`,
    "",
    "  --tool NAME     Tool(s) to install for (repeatable or comma-separated)",
    "  --all           Every supported tool",
    "  --symlink       Symlink instead of copy",
    "  --uninstall     Remove what this installer places for the chosen tools",
    "  --dry-run       Print actions without changing anything",
    "  --list          Show tools and target paths, then exit",
    "  -h, --help      This help",
    "",
    `Default with no --tool: ${DEFAULT_TOOLS.join(" ")}`,
  ].join("\n");
}

function parseArgs(argv: readonly string[]): Options {
  const options: Options = {
    tools: [],
    symlink: false,
    uninstall: false,
    dryRun: false,
    list: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--tool") {
      const value = argv[i + 1];
      if (value === undefined) throw new Error("--tool needs a value");
      options.tools.push(...value.split(","));
      i += 1;
    } else if (arg?.startsWith("--tool=")) {
      options.tools.push(...arg.slice("--tool=".length).split(","));
    } else if (arg === "--all") options.tools = [...ALL_TOOLS];
    else if (arg === "--symlink") options.symlink = true;
    else if (arg === "--uninstall") options.uninstall = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return options;
}

function userHome(): string {
  return process.env.USERPROFILE || process.env.HOME || homedir();
}

function present(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

function place(src: string, dest: string, options: Options): void {
  if (options.uninstall) {
    if (present(dest)) {
      if (options.dryRun) console.log(`+ rm ${dest}`);
      else rmSync(dest, { recursive: true, force: true });
      console.log(`removed ${dest}`);
    }
    return;
  }
  if (options.dryRun) {
    console.log(`+ install ${dest}`);
  } else {
    mkdirSync(dirname(dest), { recursive: true });
    if (present(dest)) rmSync(dest, { recursive: true, force: true });
    if (options.symlink) {
      try {
        symlinkSync(src, dest);
      } catch {
        symlinkSync(src, dest, "junction");
      }
    } else {
      cpSync(src, dest, { recursive: true });
    }
  }
  console.log(`installed ${dest}`);
}

function skillTo(dir: string, options: Options): void {
  place(join(packageRoot(), "skills", SKILL), join(dir, SKILL), options);
}

function installTool(tool: Tool, options: Options, done: Set<string>): void {
  const home = userHome();
  if (tool === "claude") skillTo(join(home, ".claude", "skills"), options);
  else if (tool === "agents" || tool === "codex") {
    if (done.has("agents")) return;
    skillTo(join(home, ".agents", "skills"), options);
    done.add("agents");
  } else if (tool === "opencode") {
    skillTo(join(home, ".config", "opencode", "skills"), options);
    place(
      join(packageRoot(), "adapters", "opencode", "commands", `${SKILL}.md`),
      join(home, ".config", "opencode", "commands", `${SKILL}.md`),
      options,
    );
  } else if (tool === "copilot") skillTo(join(home, ".copilot", "skills"), options);
  else if (tool === "cursor") skillTo(join(home, ".cursor", "skills"), options);
  else if (tool === "gemini") {
    skillTo(join(home, ".gemini", "skills"), options);
    place(
      join(packageRoot(), "adapters", "gemini", "commands", `${SKILL}.toml`),
      join(home, ".gemini", "commands", `${SKILL}.toml`),
      options,
    );
  } else {
    skillTo(join(home, ".gemini", "config", "skills"), options);
    skillTo(join(home, ".gemini", "antigravity-cli", "skills"), options);
  }
}

function isTool(value: string): value is Tool {
  return (ALL_TOOLS as readonly string[]).includes(value);
}

export function main(argv: readonly string[]): number {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage());
    return 2;
  }
  if (options.help) {
    console.log(usage());
    return 0;
  }
  if (options.list) {
    console.log(usage());
    return 0;
  }
  const tools = options.tools.length > 0 ? options.tools : DEFAULT_TOOLS;
  const skillFile = join(packageRoot(), "skills", SKILL, "SKILL.md");
  if (!existsSync(skillFile)) {
    console.error(`Cannot find ${skillFile}`);
    return 1;
  }
  const done = new Set<string>();
  for (const tool of tools) {
    if (!isTool(tool)) {
      console.error(`Unknown tool: ${tool} (use --list)`);
      return 2;
    }
    installTool(tool, options, done);
  }
  if (!options.uninstall) console.log(`Done. Restart your tool(s), then try: /${SKILL} <your task>`);
  return 0;
}
