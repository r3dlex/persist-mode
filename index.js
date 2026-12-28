// OpenCode plugin entry. No package imports: Node builtins only.
// V2 calls setup(). V1 calls server() and reads the returned config hook.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = join(ROOT, "skills");
const SKILL_FILE = join(SKILL_DIR, "persist-mode", "SKILL.md");
const DESCRIPTION =
  "Carry an approved coding task through planning, shipping, verification, and review until checks pass, a budget ends, or a blocker needs the user.";

function skillBody(markdown) {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(normalized);
  return (match?.[1] ?? normalized).trim();
}

function commandText(userText) {
  const task = typeof userText === "string" ? userText.trim() : "";
  const lead =
    "Load the persist-mode skill by its exact id and follow it. Keep the skill explicitly invoked.";
  return task ? `${lead}\n\n${task}` : lead;
}

export default {
  id: "persist-mode",

  async setup(ctx) {
    const markdown = readFileSync(SKILL_FILE, "utf8");
    await ctx.skill.transform((editor) => {
      editor.add({
        id: "persist-mode",
        name: "persist-mode",
        description: DESCRIPTION,
        autoinvoke: false,
        path: SKILL_FILE,
        content: skillBody(markdown),
      });
    });
    await ctx.command.transform((editor) => {
      editor.add({
        name: "persist-mode",
        description: DESCRIPTION,
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            text: commandText(prompt?.text),
            delivery,
          });
        },
      });
    });
  },

  async server() {
    return {
      async config(cfg) {
        cfg.skills ??= {};
        cfg.skills.paths ??= [];
        if (!cfg.skills.paths.includes(SKILL_DIR)) cfg.skills.paths.push(SKILL_DIR);
        cfg.command ??= {};
        cfg.command["persist-mode"] = {
          template: commandText("$ARGUMENTS"),
          description: DESCRIPTION,
        };
      },
    };
  },
};
