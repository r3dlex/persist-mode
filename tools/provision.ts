import { createHash } from "node:crypto";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { runOrThrow } from "../src/exec.ts";

interface Asset {
  url: string;
  sha256: string;
  binarySha256?: string;
}

interface ArmBuild {
  sourceUrl: string;
  sourceSha256: string;
  bunUrl: string;
  bunSha256: string;
  bunVersion: string;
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

export function assertAsset(asset: Asset): void {
  if (!/^[a-f0-9]{64}$/u.test(asset.sha256) || !asset.url.startsWith("https://github.com/")) {
    throw new Error("Invalid tool asset identity");
  }
  if (asset.url.includes("/r3dlex/superman/")) throw new Error("Tool assets must not depend on Superman");
}

async function download(asset: Asset): Promise<Buffer> {
  assertAsset(asset);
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
let assets: Record<string, Record<string, Asset | ArmBuild | string>> = {};

function loadEnvironment(): void {
  const expected = required("EXPECTED_PLATFORM");
  if (platform !== expected) throw new Error(`Wrong runner platform: ${platform}`);
  runnerTemp = required("RUNNER_TEMP");
  runId = required("GITHUB_RUN_ID");
  attempt = required("GITHUB_RUN_ATTEMPT");
  const assetsPath = process.env.PERSIST_TOOL_ASSETS || "tool-assets.json";
  assets = JSON.parse(readFileSync(assetsPath, "utf8")) as Record<string, Record<string, Asset | ArmBuild | string>>;
}

function toolDirectory(tool: string): string {
  const directory = join(runnerTemp, `persist-${tool}-quality-${runId}-${attempt}`);
  mkdirSync(directory, { recursive: true });
  return directory;
}

async function installDeno(): Promise<void> {
  const policy = assets.deno;
  const asset = policy?.[platform] as Asset | undefined;
  if (!asset?.binarySha256) throw new Error(`Missing deno asset for ${platform}`);
  const bytes = await download(asset);
  const entry = zipEntry(bytes, "deno");
  if (!entry) throw new Error("deno is not in the archive");
  const directory = toolDirectory("deno");
  const binary = join(directory, "deno");
  writeFileSync(binary, entry.data, { mode: 0o755 });
  const digest = createHash("sha256").update(readFileSync(binary)).digest("hex");
  if (digest !== asset.binarySha256) throw new Error(`deno executable checksum mismatch: ${digest}`);
  const version = runOrThrow([binary, "--version"], process.cwd());
  if (!version.startsWith(`deno ${String(policy.version)}`)) throw new Error(`deno version mismatch: ${version}`);
  appendFileSync(required("GITHUB_PATH"), `${directory}\n`);
  appendFileSync(required("GITHUB_ENV"), `DENO_BIN=${binary}\n`);
}

export async function installTarTool(tool: "archgate" | "trivy" | "zizmor"): Promise<void> {
  const asset = assets[tool]?.[platform] as Asset | undefined;
  if (!asset?.url) throw new Error(`Missing ${tool} asset for ${platform}`);
  const bytes = await download(asset);
  const directory = toolDirectory(tool);
  const archive = join(directory, "asset.tar.gz");
  writeFileSync(archive, bytes);
  runOrThrow(["tar", "-xzf", archive, "-C", directory], process.cwd());
  appendFileSync(required("GITHUB_PATH"), `${directory}\n`);
}

export async function buildArmArchgate(): Promise<void> {
  const spec = assets.archgate?.["linux-arm64"] as ArmBuild | undefined;
  if (!spec?.sourceUrl || !spec.bunUrl) throw new Error("Missing linux-arm64 Archgate build pins");
  const source = await download({ url: spec.sourceUrl, sha256: spec.sourceSha256 });
  const bunZip = await download({ url: spec.bunUrl, sha256: spec.bunSha256 });
  const directory = toolDirectory("archgate");
  const bunArchive = join(directory, "bun.zip");
  writeFileSync(bunArchive, bunZip);
  rmSync(join(directory, "bun-linux-aarch64"), { recursive: true, force: true });
  runOrThrow(["unzip", "-o", "-q", bunArchive, "-d", directory], process.cwd());
  const bun = join(directory, "bun-linux-aarch64", "bun");
  if (!existsSync(bun)) throw new Error("bun is not in the archive");
  chmodSync(bun, 0o755);
  const bunVersion = runOrThrow([bun, "--version"], process.cwd()).trim();
  if (bunVersion !== spec.bunVersion) throw new Error(`bun version mismatch: ${bunVersion}`);
  const archive = join(directory, "archgate-src.tar.gz");
  writeFileSync(archive, source);
  runOrThrow(["tar", "-xzf", archive, "-C", directory], process.cwd());
  const extracted = readdirSync(directory).find((name) => name.startsWith("cli-"));
  if (!extracted) throw new Error("Archgate source directory is missing");
  const sourceDir = join(directory, extracted);
  runOrThrow([bun, "install", "--frozen-lockfile"], sourceDir);
  const binary = join(directory, "archgate");
  runOrThrow(
    [
      bun,
      "build",
      "src/cli.ts",
      "--compile",
      "--bytecode",
      "--compile-exec-argv=--use-system-ca",
      `--outfile=${binary}`,
    ],
    sourceDir,
  );
  chmodSync(binary, 0o755);
  const version = runOrThrow([binary, "--version"], process.cwd());
  if (!version.includes("0.63.0")) throw new Error(`archgate version mismatch: ${version}`);
  appendFileSync(required("GITHUB_PATH"), `${directory}\n`);
}

export function prepareEnvironment(): void {
  loadEnvironment();
}

export async function provision(mode: string | undefined): Promise<void> {
  loadEnvironment();
  if (mode === "deno") await installDeno();
  else if (mode === "tools") {
    if (platform === "linux-arm64") await buildArmArchgate();
    else await installTarTool("archgate");
    if (platform === "linux-x64") {
      await installTarTool("trivy");
      await installTarTool("zizmor");
    }
  } else throw new Error("usage: provision.ts deno|tools");
}

const entry = process.argv[1];
if (entry?.endsWith("provision.ts")) await provision(process.argv[2]);
