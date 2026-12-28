/** Validate every skills/<name>/SKILL.md against the Agent Skills spec (agentskills.io/specification). */
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { parse as parseYaml } from "yaml";
import { ROOT, readText, splitSkill } from "./lib.ts";

const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ALLOWED = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools",
  // Claude Code invocation controls. Codex uses agents/openai.yaml for the same policy.
  "disable-model-invocation",
  "argument-hint",
]);
const errors: string[] = [];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const skillsRoot = join(ROOT, "skills");
const skills = readdirSync(skillsRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(skillsRoot, d.name, "SKILL.md")))
  .map((d) => ({ dir: d.name, path: join(skillsRoot, d.name, "SKILL.md") }));
if (skills.length === 0) errors.push("no skills/*/SKILL.md found");

for (const { dir, path } of skills) {
  const rel = relative(ROOT, path);
  const parts = splitSkill(readText(path));
  if (!parts) {
    errors.push(`${rel}: missing YAML frontmatter`);
    continue;
  }
  const fm: unknown = parseYaml(parts.frontmatter);
  if (!isRecord(fm)) {
    errors.push(`${rel}: frontmatter is not a mapping`);
    continue;
  }
  for (const key of Object.keys(fm)) {
    if (!ALLOWED.has(key)) errors.push(`${rel}: unknown top-level field '${key}' (put it under metadata)`);
  }
  const name = fm["name"];
  if (typeof name !== "string" || name.length < 1 || name.length > 64 || !NAME_RE.test(name)) {
    errors.push(`${rel}: invalid name ${JSON.stringify(name)}`);
  } else if (name !== dir) {
    errors.push(`${rel}: name '${name}' must match directory '${dir}'`);
  }
  const desc = fm["description"];
  if (typeof desc !== "string" || desc.length < 1 || desc.length > 1024) {
    errors.push(`${rel}: description must be 1-1024 chars`);
  } else if (!desc.toLowerCase().includes("use when")) {
    errors.push(`${rel}: description should say when to use the skill ('Use when ...')`);
  }
  const compat = fm["compatibility"];
  if (compat !== undefined && (typeof compat !== "string" || compat.length < 1 || compat.length > 500)) {
    errors.push(`${rel}: compatibility must be a 1-500 char string`);
  }
  const md = fm["metadata"];
  if (md !== undefined && (!isRecord(md) || !Object.values(md).every((v) => typeof v === "string"))) {
    errors.push(`${rel}: metadata must be a string-to-string map`);
  }
  const disable = fm["disable-model-invocation"];
  if (disable !== undefined && typeof disable !== "boolean") {
    errors.push(`${rel}: disable-model-invocation must be a boolean`);
  }
  const hint = fm["argument-hint"];
  if (hint !== undefined && (typeof hint !== "string" || hint.length < 1)) {
    errors.push(`${rel}: argument-hint must be a non-empty string`);
  }
  if (parts.body.split("\n").length > 500) errors.push(`${rel}: body over 500 lines`);
  for (const m of parts.body.matchAll(/\]\(((?:references|scripts|assets)\/[^)]+)\)/g)) {
    const ref = m[1];
    if (ref !== undefined && !existsSync(join(ROOT, "skills", dir, ref))) errors.push(`${rel}: broken link ${ref}`);
  }
  const openaiPath = join(ROOT, "skills", dir, "agents", "openai.yaml");
  if (!existsSync(openaiPath)) {
    errors.push(`${rel}: missing agents/openai.yaml`);
  } else {
    const openai: unknown = parseYaml(readText(openaiPath));
    if (!isRecord(openai) || !isRecord(openai["policy"]) || openai["policy"]["allow_implicit_invocation"] !== false) {
      errors.push(`${relative(ROOT, openaiPath)}: policy.allow_implicit_invocation must be false`);
    }
  }
}

const plugin: unknown = JSON.parse(readText(join(ROOT, ".claude-plugin/plugin.json")));
const market: unknown = JSON.parse(readText(join(ROOT, ".claude-plugin/marketplace.json")));
if (!isRecord(plugin) || !isRecord(market)) {
  errors.push("plugin manifests must be JSON objects");
} else {
  for (const key of ["name", "owner", "plugins"]) {
    if (!(key in market)) errors.push(`marketplace.json: missing '${key}'`);
  }
  const entries: unknown[] = Array.isArray(market["plugins"]) ? market["plugins"] : [];
  const names = entries.filter(isRecord).map((p) => p["name"]);
  if (!names.includes(plugin["name"])) errors.push("marketplace.json entry name must equal plugin.json name");
}

const AGENT_PLUGIN_SCHEMA = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const rootPluginPath = join(ROOT, "plugin.json");
const codexPluginPath = join(ROOT, ".codex-plugin/plugin.json");
const codexMarketPath = join(ROOT, ".agents/plugins/marketplace.json");
for (const path of [rootPluginPath, codexPluginPath, codexMarketPath]) {
  if (!existsSync(path)) errors.push(`missing ${relative(ROOT, path)}`);
}
if (existsSync(rootPluginPath) && existsSync(codexPluginPath) && existsSync(codexMarketPath) && isRecord(plugin)) {
  const rootPlugin: unknown = JSON.parse(readText(rootPluginPath));
  const codexPlugin: unknown = JSON.parse(readText(codexPluginPath));
  const codexMarket: unknown = JSON.parse(readText(codexMarketPath));
  if (!isRecord(rootPlugin) || rootPlugin["$schema"] !== AGENT_PLUGIN_SCHEMA || rootPlugin["name"] !== plugin["name"]) {
    errors.push("plugin.json must use the Agent Plugins 1.0.0 schema and the Claude plugin name");
  }
  if (!isRecord(codexPlugin) || codexPlugin["name"] !== plugin["name"] || codexPlugin["skills"] !== "./skills/") {
    errors.push(".codex-plugin/plugin.json must name the plugin and point skills at ./skills/");
  }
  if (!isRecord(codexMarket) || typeof codexMarket["name"] !== "string") {
    errors.push(".agents/plugins/marketplace.json must be a marketplace object with a name");
  } else {
    const entries: unknown[] = Array.isArray(codexMarket["plugins"]) ? codexMarket["plugins"] : [];
    const entry = entries.find(isRecord);
    const source = entry?.["source"];
    if (!entry || entry["name"] !== plugin["name"] || !isRecord(source) || source["source"] !== "local" || source["path"] !== "./") {
      errors.push(".agents/plugins/marketplace.json must list this plugin with source.path ./");
    }
  }
  if (!existsSync(join(ROOT, "skills", "persist-mode", "SKILL.md"))) {
    errors.push("canonical skills/persist-mode/SKILL.md is missing");
  }
}

const rootPackagePath = join(ROOT, "package.json");
const pluginEntryPath = join(ROOT, "index.js");
if (!existsSync(rootPackagePath)) {
  errors.push("missing root package.json");
} else {
  const rootPackage: unknown = JSON.parse(readText(rootPackagePath));
  if (!isRecord(rootPackage)) {
    errors.push("root package.json must be an object");
  } else {
    for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      const value = rootPackage[key];
      if (value !== undefined && (!isRecord(value) || Object.keys(value).length > 0)) {
        errors.push(`root package.json must not declare ${key}`);
      }
    }
    const exportsField = rootPackage["exports"];
    if (rootPackage["main"] !== "./index.js" || !isRecord(exportsField) || exportsField["."] !== "./index.js") {
      errors.push("root package.json must export ./index.js as the OpenCode plugin entry");
    }
  }
}
if (!existsSync(pluginEntryPath)) {
  errors.push("missing index.js OpenCode plugin entry");
} else {
  const entry = readText(pluginEntryPath);
  for (const match of entry.matchAll(/\b(?:import|export)\b[\s\S]*?\bfrom\s+["']([^"']+)["']/g)) {
    const spec = match[1];
    if (spec !== undefined && !spec.startsWith("node:")) {
      errors.push(`index.js imports a package (${spec}); the OpenCode entry may import Node builtins only`);
    }
  }
  if (/\brequire\s*\(/.test(entry) || /\bimport\s*\(/.test(entry)) {
    errors.push("index.js must not use require() or dynamic import()");
  }
  if (!entry.includes('id: "persist-mode"') || !entry.includes("async setup(") || !entry.includes("async server(")) {
    errors.push("index.js must export id persist-mode with setup() and server()");
  }
  if (!entry.includes("autoinvoke: false")) {
    errors.push("index.js must register persist-mode with autoinvoke false");
  }
}

if (errors.length > 0) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  process.exit(1);
}
console.log(`OK: ${skills.length} skill(s) valid, plugin manifests consistent`);
