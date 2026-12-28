/**
 * Build per-tool command/prompt adapters from the canonical skills/persist-mode/SKILL.md.
 *   node scripts/build-adapters.ts          write adapters/
 *   node scripts/build-adapters.ts --check  exit 1 if adapters/ is out of sync
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseToml } from "smol-toml";
import { ROOT, SKILL_PATH, readText, splitSkill } from "./lib.ts";

const REPO_URL = "https://github.com/r3dlex/persist-mode/blob/main/skills/persist-mode/";
const HEADER = "<!-- GENERATED from skills/persist-mode/SKILL.md by tools/scripts/build-adapters.ts. Do not edit. -->";
const SHORT =
  "Carry an approved coding task through planning, shipping, verification, and review until checks pass, a budget ends, or a blocker needs the user.";

/** Command files live outside the skill folder, so relative reference links must become URLs. */
function absolutize(body: string): string {
  return body.replace(/\]\((references\/[^)]+)\)/g, (_m, rel: string) => `](${REPO_URL}${rel})`);
}

export function buildAdapters(): Map<string, string> {
  const parts = splitSkill(readText(SKILL_PATH));
  if (!parts) throw new Error("SKILL.md has no frontmatter");
  const body = absolutize(parts.body.trim()) + "\n";
  const out = new Map<string, string>();

  out.set(
    "adapters/opencode/commands/persist-mode.md",
    `---\ndescription: ${SHORT}\n---\n${HEADER}\n\n${body}\n\n## Task to persist\n\n$ARGUMENTS\n`,
  );
  out.set(
    "adapters/copilot/prompts/persist-mode.prompt.md",
    `---\ndescription: ${SHORT}\n---\n${HEADER}\n\n${body}\n\n## Task to persist\n\n\${input:task:Paste the task, tickets, and any budget or autonomy choices}\n`,
  );

  const tomlBody = (body + "\n## Task to persist\n\n{{args}}\n").replaceAll("\\", "\\\\");
  if (tomlBody.includes("'''")) throw new Error("SKILL.md body must not contain ''' (breaks TOML)");
  const toml =
    "# GENERATED from skills/persist-mode/SKILL.md by tools/scripts/build-adapters.ts. Do not edit.\n" +
    `description = "${SHORT}"\n` +
    `prompt = '''\n${tomlBody}'''\n`;
  const parsed = parseToml(toml);
  if (typeof parsed["prompt"] !== "string" || typeof parsed["description"] !== "string") {
    throw new Error("generated Gemini TOML is missing prompt/description");
  }
  out.set("adapters/gemini/commands/persist-mode.toml", toml);
  return out;
}

function main(): void {
  const check = process.argv.includes("--check");
  const stale: string[] = [];
  for (const [rel, content] of buildAdapters()) {
    const path = join(ROOT, rel);
    if (check) {
      if (!existsSync(path) || readText(path).replace(/\r\n/g, "\n") !== content) stale.push(rel);
    } else {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content);
      console.log(`wrote ${rel}`);
    }
  }
  if (stale.length > 0) {
    console.error(`Out of sync (run npm run build):\n  ${stale.join("\n  ")}`);
    process.exit(1);
  }
  if (check) console.log("adapters in sync");
}

main();
