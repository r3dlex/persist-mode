import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = join(ROOT, "skills");
const SKILL_FILE = join(SKILL_DIR, "persist-mode", "SKILL.md");
const DESCRIPTION =
  "Carry an approved coding task through planning, shipping, verification, and review until checks pass, a budget ends, or a blocker needs the user.";

export function skillBody(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(normalized);
  return (match?.[1] ?? normalized).trim();
}

export function commandText(userText: string | undefined): string {
  const task = typeof userText === "string" ? userText.trim() : "";
  const lead = "Load the persist-mode skill by its exact id and follow it. Keep the skill explicitly invoked.";
  return task ? `${lead}\n\n${task}` : lead;
}

interface SkillEditor {
  add(skill: {
    id: string;
    name: string;
    description: string;
    autoinvoke: boolean;
    path: string;
    content: string;
  }): void;
}

interface CommandEditor {
  add(command: {
    name: string;
    description: string;
    execute(input: { sessionID: string; prompt: { text?: string }; delivery: unknown }): Promise<void>;
  }): void;
}

interface PluginContext {
  skill: { transform(callback: (editor: SkillEditor) => void): Promise<unknown> };
  command: { transform(callback: (editor: CommandEditor) => void): Promise<unknown> };
  session: {
    prompt(input: { sessionID: string; text: string; delivery: unknown }): Promise<unknown>;
  };
}

interface V1Config {
  skills?: { paths?: string[] };
  command?: Record<string, { template: string; description: string }>;
}

export default {
  id: "persist-mode",

  async setup(ctx: PluginContext): Promise<void> {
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
            text: commandText(prompt.text),
            delivery,
          });
        },
      });
    });
  },

  async server(): Promise<{ config(cfg: V1Config): Promise<void> }> {
    return {
      async config(cfg: V1Config): Promise<void> {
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
