import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import plugin, { commandText, skillBody } from "../index.ts";

describe("plugin helpers", () => {
  it("strips frontmatter and keeps the body", () => {
    expect(skillBody("---\nname: persist-mode\n---\n\n# Persist mode\n")).toBe("# Persist mode");
  });

  it("returns the original text when frontmatter is absent", () => {
    expect(skillBody("plain body")).toBe("plain body");
  });

  it("normalizes CRLF before stripping frontmatter", () => {
    expect(skillBody("---\r\nname: persist-mode\r\n---\r\nBody\r\n")).toBe("Body");
  });

  it("requires the frontmatter fence at the start and end of the header", () => {
    expect(skillBody("intro\n---\nname: persist-mode\n---\nBody\n")).toContain("intro");
    expect(skillBody("---\nname: persist-mode\n---\nBody\nextra")).toBe("Body\nextra");
  });

  it("starts the skill with and without a user task", () => {
    expect(commandText(undefined)).toContain("persist-mode");
    expect(commandText("  ship it  ")).toContain("ship it");
    expect(commandText("   ")).not.toContain("\n\n");
  });
});

describe("plugin registration", () => {
  it("registers the canonical skill and command", async () => {
    const skills: unknown[] = [];
    const commands: Array<{
      execute(input: { sessionID: string; prompt: { text?: string }; delivery: unknown }): Promise<void>;
    }> = [];
    const prompts: unknown[] = [];
    await plugin.setup({
      skill: {
        transform: async (callback) => {
          callback({ add: (skill) => skills.push(skill) });
        },
      },
      command: {
        transform: async (callback) => {
          callback({ add: (command) => commands.push(command) });
        },
      },
      session: {
        prompt: async (input) => {
          prompts.push(input);
        },
      },
    });
    expect(plugin.id).toBe("persist-mode");
    expect(skills).toHaveLength(1);
    const skill = skills[0] as { autoinvoke: boolean; path: string; content: string };
    expect(skill.autoinvoke).toBe(false);
    expect(skill.path.endsWith(join("skills", "persist-mode", "SKILL.md"))).toBe(true);
    expect(skill.content.startsWith("# Persist mode")).toBe(true);
    expect(readFileSync(skill.path, "utf8")).toContain("disable-model-invocation: true");
    const command = commands[0];
    expect(command).toBeDefined();
    await command?.execute({ sessionID: "ses_1", prompt: { text: "finish the task" }, delivery: "queue" });
    expect(prompts).toEqual([
      {
        text: commandText("finish the task"),
        sessionID: "ses_1",
        delivery: "queue",
      },
    ]);
  });

  it("adds the skills directory and V1 command", async () => {
    const hooks = await plugin.server();
    const cfg: { skills?: { paths?: string[] }; command?: Record<string, { template: string; description: string }> } =
      {};
    await hooks.config(cfg);
    await hooks.config(cfg);
    expect(cfg.skills?.paths).toHaveLength(1);
    expect(cfg.skills?.paths?.[0]?.endsWith("skills")).toBe(true);
    expect(cfg.command?.["persist-mode"]?.template).toContain("$ARGUMENTS");
  });
});
