import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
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
  force: boolean;
  help: boolean;
}

const WINDOWS_FLAGS: Record<string, string> = {
  tool: "--tool",
  all: "--all",
  symlink: "--symlink",
  uninstall: "--uninstall",
  dryrun: "--dry-run",
  "dry-run": "--dry-run",
  list: "--list",
  force: "--force",
  help: "--help",
  h: "-h",
};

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
    "  --force         Replace or remove a destination that is not a persist-mode install",
    "  -h, --help      This help",
    "",
    "Windows forms such as -Tool, -All, -Symlink, -Uninstall, -DryRun, -List, and -Force are accepted.",
    "",
    `Default with no --tool: ${DEFAULT_TOOLS.join(" ")}`,
  ].join("\n");
}

function normalizeFlag(arg: string): string {
  if (arg === "-h" || arg.startsWith("--") || !arg.startsWith("-")) return arg;
  const body = arg.slice(1);
  const split = body.search(/[:=]/u);
  const name = (split === -1 ? body : body.slice(0, split)).toLowerCase();
  const mapped = WINDOWS_FLAGS[name];
  if (mapped === undefined) return arg;
  if (split === -1) return mapped;
  return `${mapped}=${body.slice(split + 1)}`;
}

function parseArgs(argv: readonly string[]): Options {
  const options: Options = {
    tools: [],
    symlink: false,
    uninstall: false,
    dryRun: false,
    list: false,
    force: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = normalizeFlag(argv[i] ?? "");
    if (arg === "--tool") {
      const value = argv[i + 1];
      if (value === undefined) throw new Error("--tool needs a value");
      options.tools.push(...value.split(","));
      i += 1;
    } else if (arg.startsWith("--tool=")) {
      options.tools.push(...arg.slice("--tool=".length).split(","));
    } else if (arg === "--all") options.tools = [...ALL_TOOLS];
    else if (arg === "--symlink") options.symlink = true;
    else if (arg === "--uninstall") options.uninstall = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--list") options.list = true;
    else if (arg === "--force") options.force = true;
    else if (arg === "-h" || arg === "--help") options.help = true;
    else throw new Error(`Unknown option: ${argv[i]}`);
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

function ownedContent(path: string): boolean {
  const stat = lstatSync(path);
  if (stat.isDirectory()) {
    const skill = join(path, "SKILL.md");
    if (!existsSync(skill) || lstatSync(skill).isSymbolicLink()) return false;
    return /^name:\s*persist-mode\s*$/mu.test(readFileSync(skill, "utf8"));
  }
  if (!stat.isFile()) return false;
  const text = readFileSync(path, "utf8");
  return text.includes("persist-mode") && text.includes("GENERATED from skills/persist-mode");
}

function isOwned(dest: string): boolean {
  if (!present(dest)) return true;
  const stat = lstatSync(dest);
  if (!stat.isSymbolicLink()) return ownedContent(dest);
  try {
    return ownedContent(realpathSync(dest));
  } catch {
    return false;
  }
}

function removeDest(dest: string): void {
  const stat = lstatSync(dest);
  if (stat.isSymbolicLink() || stat.isFile()) unlinkSync(dest);
  else rmSync(dest, { recursive: true, force: true });
}

function assertOwned(dest: string, options: Options): void {
  if (options.force || isOwned(dest)) return;
  throw new Error(`Refusing to change ${dest}: not a persist-mode install (pass --force)`);
}

function place(src: string, dest: string, options: Options): void {
  if (present(dest)) assertOwned(dest, options);
  if (options.uninstall) {
    if (present(dest)) {
      if (options.dryRun) console.log(`+ rm ${dest}`);
      else removeDest(dest);
      console.log(`removed ${dest}`);
    }
    return;
  }
  if (options.dryRun) {
    console.log(`+ install ${dest}`);
  } else {
    mkdirSync(dirname(dest), { recursive: true });
    if (present(dest)) removeDest(dest);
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

function destinations(tool: Tool, home: string): string[] {
  if (tool === "claude") return [join(home, ".claude", "skills", SKILL)];
  if (tool === "agents" || tool === "codex") return [join(home, ".agents", "skills", SKILL)];
  if (tool === "opencode") {
    return [
      join(home, ".config", "opencode", "skills", SKILL),
      join(home, ".config", "opencode", "commands", `${SKILL}.md`),
    ];
  }
  if (tool === "copilot") return [join(home, ".copilot", "skills", SKILL)];
  if (tool === "cursor") return [join(home, ".cursor", "skills", SKILL)];
  if (tool === "gemini") {
    return [join(home, ".gemini", "skills", SKILL), join(home, ".gemini", "commands", `${SKILL}.toml`)];
  }
  return [join(home, ".gemini", "config", "skills", SKILL), join(home, ".gemini", "antigravity-cli", "skills", SKILL)];
}

function sourceFor(dest: string): string {
  if (dest.endsWith(`${SKILL}.md`)) return join(packageRoot(), "adapters", "opencode", "commands", `${SKILL}.md`);
  if (dest.endsWith(`${SKILL}.toml`)) return join(packageRoot(), "adapters", "gemini", "commands", `${SKILL}.toml`);
  return join(packageRoot(), "skills", SKILL);
}

function installTool(tool: Tool, options: Options, done: Set<string>): void {
  const key = tool === "codex" ? "agents" : tool;
  if (done.has(key)) return;
  done.add(key);
  for (const dest of destinations(tool, userHome())) place(sourceFor(dest), dest, options);
}

function isTool(value: string): value is Tool {
  return (ALL_TOOLS as readonly string[]).includes(value);
}

function printList(): void {
  const home = userHome();
  for (const tool of ALL_TOOLS) {
    console.log(tool);
    for (const dest of destinations(tool, home)) console.log(`  ${dest}`);
  }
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
    printList();
    return 0;
  }
  const tools = options.tools.length > 0 ? options.tools : DEFAULT_TOOLS;
  const skillFile = join(packageRoot(), "skills", SKILL, "SKILL.md");
  if (!existsSync(skillFile)) {
    console.error(`Cannot find ${skillFile}`);
    return 1;
  }
  const done = new Set<string>();
  try {
    for (const tool of tools) {
      if (!isTool(tool)) {
        console.error(`Unknown tool: ${tool} (use --list)`);
        return 2;
      }
      installTool(tool, options, done);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
  if (!options.uninstall) console.log(`Done. Restart your tool(s), then try: /${SKILL} <your task>`);
  return 0;
}

export function listedTools(): readonly string[] {
  return ALL_TOOLS;
}
