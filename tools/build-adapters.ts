import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_PATH = join(ROOT, "skills", "persist-mode", "SKILL.md");
const REPO_URL = "https://github.com/r3dlex/persist-mode/blob/main/skills/persist-mode/";
const HEADER = "<!-- GENERATED from skills/persist-mode/SKILL.md by tools/build-adapters.ts. Do not edit. -->";
const SHORT =
  "Carry an approved coding task through planning, shipping, verification, and review until checks pass, a budget ends, or a blocker needs the user.";

function splitSkill(markdown: string): string | undefined {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(normalized);
  return match?.[1];
}

function absolutize(body: string): string {
  return body.replace(/\]\((references\/[^)]+)\)/g, (_match, rel: string) => `](${REPO_URL}${rel})`);
}

export function buildAdapters(skillText = readFileSync(SKILL_PATH, "utf8")): Map<string, string> {
  const bodyPart = splitSkill(skillText);
  if (bodyPart === undefined) throw new Error("SKILL.md has no frontmatter");
  const body = `${absolutize(bodyPart.trim())}\n`;
  const out = new Map<string, string>();
  out.set(
    "adapters/opencode/commands/persist-mode.md",
    `---\ndescription: ${SHORT}\n---\n${HEADER}\n\n${body}\n\n## Task to persist\n\n$ARGUMENTS\n`,
  );
  out.set(
    "adapters/copilot/prompts/persist-mode.prompt.md",
    `---\ndescription: ${SHORT}\n---\n${HEADER}\n\n${body}\n\n## Task to persist\n\n\${input:task:Paste the task, tickets, and any budget or autonomy choices}\n`,
  );
  const tomlBody = `${body}\n## Task to persist\n\n{{args}}\n`.replaceAll("\\", "\\\\");
  if (tomlBody.includes("'''")) throw new Error("SKILL.md body must not contain '''");
  out.set(
    "adapters/gemini/commands/persist-mode.toml",
    `# GENERATED from skills/persist-mode/SKILL.md by tools/build-adapters.ts. Do not edit.\ndescription = "${SHORT}"\nprompt = '''\n${tomlBody}'''\n`,
  );
  return out;
}

export function syncAdapters(check: boolean, root = ROOT): string[] {
  const stale: string[] = [];
  for (const [rel, content] of buildAdapters()) {
    const path = join(root, rel);
    if (check) {
      const current = existsSync(path) ? readFileSync(path, "utf8").replace(/\r\n/g, "\n") : "";
      if (current !== content) stale.push(rel);
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
    }
  }
  return stale;
}

export function runAdapterCli(check: boolean, root = ROOT): number {
  const stale = syncAdapters(check, root);
  if (stale.length > 0) {
    console.error(`Out of sync (run node tools/build-adapters.ts):\n  ${stale.join("\n  ")}`);
    return 1;
  }
  console.log(check ? "adapters in sync" : "adapters written");
  return 0;
}

const entry = process.argv[1];
if (entry?.endsWith("build-adapters.ts")) process.exit(runAdapterCli(process.argv.includes("--check")));
