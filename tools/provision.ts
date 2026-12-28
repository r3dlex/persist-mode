import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { runOrThrow } from "../src/exec.ts";

interface Asset {
  url: string;
  sha256: string;
  binarySha256?: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}

export function zipEntry(bytes: Buffer, suffix: string): { name: string; data: Buffer } | undefined {
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (bytes.readUInt32LE(offset) !== 0x04034b50) break;
    const method = bytes.readUInt16LE(offset + 8);
    const compressed = bytes.readUInt32LE(offset + 18);
    const nameLen = bytes.readUInt16LE(offset + 26);
    const extraLen = bytes.readUInt16LE(offset + 28);
    const name = bytes.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const start = offset + 30 + nameLen + extraLen;
    const payload = bytes.subarray(start, start + compressed);
    if (name === suffix || name.endsWith(`/${suffix}`)) {
      const data = method === 0 ? Buffer.from(payload) : inflateRawSync(payload);
      return { name, data };
    }
    offset = start + compressed;
  }
  return undefined;
}

async function download(asset: Asset): Promise<Buffer> {
  if (!/^[a-f0-9]{64}$/u.test(asset.sha256) || !asset.url.startsWith("https://github.com/")) {
    throw new Error("Invalid tool asset identity");
  }
  const response = await fetch(asset.url);
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== asset.sha256) throw new Error("Archive checksum mismatch");
  return bytes;
}

const platform = `${process.platform}-${process.arch}`;
let runnerTemp = "";
let runId = "";
let attempt = "";
let assets: Record<string, Record<string, Asset | string>> = {};

function loadEnvironment(): void {
  const expected = required("EXPECTED_PLATFORM");
  if (platform !== expected) throw new Error(`Wrong runner platform: ${platform}`);
  runnerTemp = required("RUNNER_TEMP");
  runId = required("GITHUB_RUN_ID");
  attempt = required("GITHUB_RUN_ATTEMPT");
  assets = JSON.parse(readFileSync("tool-assets.json", "utf8")) as Record<string, Record<string, Asset | string>>;
}

async function installDeno(): Promise<void> {
  const policy = assets.deno;
  const asset = policy?.[platform] as Asset | undefined;
  if (!asset?.binarySha256) throw new Error(`Missing deno asset for ${platform}`);
  const bytes = await download(asset);
  const entry = zipEntry(bytes, "deno");
  if (!entry) throw new Error("deno is not in the archive");
  const directory = join(runnerTemp, `persist-deno-quality-${runId}-${attempt}`);
  mkdirSync(directory, { recursive: true });
  const binary = join(directory, "deno");
  writeFileSync(binary, entry.data, { mode: 0o755 });
  const digest = createHash("sha256").update(readFileSync(binary)).digest("hex");
  if (digest !== asset.binarySha256) throw new Error(`deno executable checksum mismatch: ${digest}`);
  const version = runOrThrow([binary, "--version"], process.cwd());
  if (!version.startsWith(`deno ${String(policy.version)}`)) throw new Error(`deno version mismatch: ${version}`);
  appendFileSync(required("GITHUB_PATH"), `${directory}\n`);
  appendFileSync(required("GITHUB_ENV"), `DENO_BIN=${binary}\n`);
}

async function installTarTool(tool: "archgate" | "trivy"): Promise<void> {
  const asset = assets[tool]?.[platform] as Asset | undefined;
  if (!asset) throw new Error(`Missing ${tool} asset for ${platform}`);
  const bytes = await download(asset);
  const directory = join(runnerTemp, `persist-${tool}-quality-${runId}-${attempt}`);
  mkdirSync(directory, { recursive: true });
  const archive = join(directory, "asset.tar.gz");
  writeFileSync(archive, bytes);
  runOrThrow(["tar", "-xzf", archive, "-C", directory], process.cwd());
  appendFileSync(required("GITHUB_PATH"), `${directory}\n`);
}

export async function provision(mode: string | undefined): Promise<void> {
  loadEnvironment();
  if (mode === "deno") await installDeno();
  else if (mode === "tools") {
    await installTarTool("archgate");
    if (platform === "linux-x64") await installTarTool("trivy");
  } else throw new Error("usage: provision.ts deno|tools");
}

const entry = process.argv[1];
if (entry?.endsWith("provision.ts")) await provision(process.argv[2]);
