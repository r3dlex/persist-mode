import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { run } from "../src/exec.ts";
import { buildArmArchgate, installTarTool, prepareEnvironment, provision, zipEntry } from "../tools/provision.ts";

vi.mock("../src/exec.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/exec.ts")>();
  return {
    ...actual,
    runOrThrow(argv: readonly string[], cwd: string): string {
      const command = argv[0] ?? "";
      if (command.endsWith("/bun") && argv[1] === "--version") return "1.4.5\n";
      if (command.endsWith("/bun") && argv[1] === "install") return "";
      if (command.endsWith("/bun") && argv[1] === "build") {
        const outfile = argv.find((arg) => arg.startsWith("--outfile="))?.slice("--outfile=".length);
        if (outfile) {
          writeFileSync(outfile, "#!/usr/bin/env node\nconsole.log('archgate 0.63.0')\n", { mode: 0o755 });
        }
        return "";
      }
      return actual.runOrThrow(argv, cwd);
    },
  };
});

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true });
  temps.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function sha(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function archiveZip(name: string, payload: Buffer): Buffer {
  const nameBuf = Buffer.from(name);
  const crc = crc32(payload);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(payload.length, 18);
  local.writeUInt32LE(payload.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(payload.length, 20);
  central.writeUInt32LE(payload.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  const localPart = Buffer.concat([local, nameBuf, payload]);
  const centralPart = Buffer.concat([central, nameBuf]);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralPart.length, 12);
  end.writeUInt32LE(localPart.length, 16);
  return Buffer.concat([localPart, centralPart, end]);
}

function storedZip(name: string, payload: Buffer): Buffer {
  const nameBuf = Buffer.from(name);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(0, 8);
  header.writeUInt32LE(payload.length, 18);
  header.writeUInt32LE(payload.length, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  return Buffer.concat([header, nameBuf, payload]);
}

function deflatedZip(name: string, payload: Buffer): Buffer {
  const nameBuf = Buffer.from(name);
  const compressed = deflateRawSync(payload);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(8, 8);
  header.writeUInt32LE(compressed.length, 18);
  header.writeUInt32LE(payload.length, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  return Buffer.concat([header, nameBuf, compressed]);
}

function script(text: string): Buffer {
  return Buffer.from(`#!/usr/bin/env node\n${text}\n`);
}

describe("provision helpers", () => {
  it("inflates a deflated zip entry", () => {
    const archive = deflatedZip("pkg/deno", Buffer.from("payload"));
    expect(zipEntry(archive, "deno")?.data.toString()).toBe("payload");
  });
});

describe("provision installs", () => {
  it("installs checksum-locked tools for the current platform", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-provision-"));
    temps.push(root);
    const runnerTemp = join(root, "temp");
    mkdirSync(runnerTemp);
    const githubPath = join(root, "github-path");
    const githubEnv = join(root, "github-env");
    writeFileSync(githubPath, "");
    writeFileSync(githubEnv, "");

    const denoBin = script('console.log("deno 2.9.9")');
    const denoZip = storedZip("deno", denoBin);
    const platform = `${process.platform}-${process.arch}`;
    const assets: Record<string, unknown> = {
      deno: {
        version: "2.9.9",
        [platform]: {
          url: "https://github.com/denoland/deno/releases/download/v2.9.9/deno.zip",
          sha256: sha(denoZip),
          binarySha256: sha(denoBin),
        },
      },
      archgate: { version: "0.63.0" },
      trivy: { version: "0.77.0" },
      zizmor: { version: "1.33.1" },
    };

    const archgateBin = script('console.log("0.63.0")');
    const trivyBin = script('console.log("trivy")');
    const archgateTar = join(root, "archgate.tar.gz");
    const trivyTar = join(root, "trivy.tar.gz");
    const pack = join(root, "pack");
    mkdirSync(pack);
    writeFileSync(join(pack, "archgate"), archgateBin, { mode: 0o755 });
    writeFileSync(join(pack, "trivy"), trivyBin, { mode: 0o755 });
    writeFileSync(join(pack, "zizmor"), script('console.log("zizmor")'), { mode: 0o755 });
    run(["tar", "-czf", archgateTar, "-C", pack, "archgate"], root);
    run(["tar", "-czf", trivyTar, "-C", pack, "trivy"], root);
    const zizmorTar = join(root, "zizmor.tar.gz");
    run(["tar", "-czf", zizmorTar, "-C", pack, "zizmor"], root);
    const archgateBytes = readFileSync(archgateTar);
    const trivyBytes = readFileSync(trivyTar);
    const zizmorBytes = readFileSync(zizmorTar);

    if (platform === "linux-arm64") {
      const bunZip = archiveZip("bun-linux-aarch64/bun", script('console.log("1.4.5")'));
      const sourceTar = join(root, "src.tar.gz");
      const sourceRoot = join(root, "cli-0.63.0");
      mkdirSync(join(sourceRoot, "src"), { recursive: true });
      writeFileSync(join(sourceRoot, "src", "cli.ts"), "export {}\n");
      run(["tar", "-czf", sourceTar, "-C", root, "cli-0.63.0"], root);
      const sourceBytes = readFileSync(sourceTar);
      (assets.archgate as Record<string, unknown>)["linux-arm64"] = {
        sourceUrl: "https://github.com/archgate/cli/archive/refs/tags/v0.63.0.tar.gz",
        sourceSha256: sha(sourceBytes),
        bunUrl: "https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-linux-aarch64.zip",
        bunSha256: sha(bunZip),
        bunVersion: "1.4.5",
      };
      vi.stubGlobal("fetch", async (url: string) => {
        const body = url.includes("deno") ? denoZip : url.includes("bun-v1.4.5") ? bunZip : sourceBytes;
        return { ok: true, status: 200, arrayBuffer: async () => body };
      });
    } else {
      (assets.archgate as Record<string, unknown>)[platform] = {
        url: "https://github.com/archgate/cli/releases/download/v0.63.0/archgate.tar.gz",
        sha256: sha(archgateBytes),
      };
      (assets.trivy as Record<string, unknown>)[platform] = {
        url: "https://github.com/aquasecurity/trivy/releases/download/v0.77.0/trivy.tar.gz",
        sha256: sha(trivyBytes),
      };
      (assets.zizmor as Record<string, unknown>)[platform] = {
        url: "https://github.com/zizmorcore/zizmor/releases/download/v1.33.1/zizmor.tar.gz",
        sha256: sha(zizmorBytes),
      };
      vi.stubGlobal("fetch", async (url: string) => {
        const body = url.includes("deno")
          ? denoZip
          : url.includes("trivy")
            ? trivyBytes
            : url.includes("zizmor")
              ? zizmorBytes
              : archgateBytes;
        return { ok: true, status: 200, arrayBuffer: async () => body };
      });
    }

    const assetsPath = join(root, "tool-assets.json");
    writeFileSync(assetsPath, JSON.stringify(assets));
    const previous = process.cwd();
    process.chdir(root);
    process.env.EXPECTED_PLATFORM = platform;
    process.env.RUNNER_TEMP = runnerTemp;
    process.env.GITHUB_RUN_ID = "1";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.GITHUB_PATH = githubPath;
    process.env.GITHUB_ENV = githubEnv;
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    try {
      await provision("deno");
      await provision("tools");
      expect(readFileSync(githubPath, "utf8")).toContain("persist-deno-quality");
    } finally {
      process.chdir(previous);
      delete process.env.PERSIST_TOOL_ASSETS;
    }
  });

  it("rejects a bad provision mode and a checksum mismatch", async () => {
    process.env.EXPECTED_PLATFORM = `${process.platform}-${process.arch}`;
    process.env.RUNNER_TEMP = tmpdir();
    process.env.GITHUB_RUN_ID = "1";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    await expect(provision("nope")).rejects.toThrow(/usage/);
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => Buffer.from("nope"),
    }));
    await expect(provision("deno")).rejects.toThrow(/checksum|Missing|deno/);
    delete process.env.EXPECTED_PLATFORM;
    await expect(provision("deno")).rejects.toThrow(/Missing EXPECTED_PLATFORM/);
    process.env.EXPECTED_PLATFORM = "not-this-platform";
    await expect(provision("deno")).rejects.toThrow(/Wrong runner platform/);
  });

  it("rejects a failed download and a missing archive entry", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-provision-bad-"));
    temps.push(root);
    const assetsPath = join(root, "tool-assets.json");
    const platform = `${process.platform}-${process.arch}`;
    writeFileSync(
      assetsPath,
      JSON.stringify({
        deno: {
          version: "2.9.9",
          [platform]: {
            url: "https://github.com/denoland/deno/releases/download/v2.9.9/deno.zip",
            sha256: sha(Buffer.from("zip")),
            binarySha256: "a".repeat(64),
          },
        },
      }),
    );
    process.env.EXPECTED_PLATFORM = platform;
    process.env.RUNNER_TEMP = root;
    process.env.GITHUB_RUN_ID = "3";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 503, arrayBuffer: async () => Buffer.from("zip") }));
    await expect(provision("deno")).rejects.toThrow(/Download failed/);
    const emptyZip = storedZip("other", Buffer.from("x"));
    writeFileSync(
      assetsPath,
      JSON.stringify({
        deno: {
          version: "2.9.9",
          [platform]: {
            url: "https://github.com/denoland/deno/releases/download/v2.9.9/deno.zip",
            sha256: sha(emptyZip),
            binarySha256: "a".repeat(64),
          },
        },
      }),
    );
    vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, arrayBuffer: async () => emptyZip }));
    await expect(provision("deno")).rejects.toThrow(/not in the archive/);
    delete process.env.PERSIST_TOOL_ASSETS;
  });

  it("builds linux-arm64 Archgate from pinned source and Bun", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-arm-"));
    temps.push(root);
    const runnerTemp = join(root, "temp");
    mkdirSync(runnerTemp);
    const githubPath = join(root, "github-path");
    writeFileSync(githubPath, "");
    const bunZip = archiveZip("bun-linux-aarch64/bun", script('console.log("1.4.5")'));
    const sourceRoot = join(root, "cli-0.63.0");
    mkdirSync(join(sourceRoot, "src"), { recursive: true });
    writeFileSync(join(sourceRoot, "src", "cli.ts"), "export {}\n");
    const sourceTar = join(root, "src.tar.gz");
    run(["tar", "-czf", sourceTar, "-C", root, "cli-0.63.0"], root);
    const sourceBytes = readFileSync(sourceTar);
    const assetsPath = join(root, "tool-assets.json");
    writeFileSync(
      assetsPath,
      JSON.stringify({
        archgate: {
          "linux-arm64": {
            sourceUrl: "https://github.com/archgate/cli/archive/refs/tags/v0.63.0.tar.gz",
            sourceSha256: sha(sourceBytes),
            bunUrl: "https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-linux-aarch64.zip",
            bunSha256: sha(bunZip),
            bunVersion: "1.4.5",
          },
        },
      }),
    );
    vi.stubGlobal("fetch", async (url: string) => {
      const body = url.includes("bun-v1.4.5") ? bunZip : sourceBytes;
      return { ok: true, status: 200, arrayBuffer: async () => body };
    });
    const previous = process.cwd();
    process.chdir(root);
    process.env.EXPECTED_PLATFORM = `${process.platform}-${process.arch}`;
    process.env.RUNNER_TEMP = runnerTemp;
    process.env.GITHUB_RUN_ID = "2";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.GITHUB_PATH = githubPath;
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    try {
      prepareEnvironment();
      await buildArmArchgate();
      expect(readFileSync(githubPath, "utf8")).toContain("persist-archgate-quality");
      writeFileSync(assetsPath, JSON.stringify({ archgate: {} }));
      prepareEnvironment();
      await expect(buildArmArchgate()).rejects.toThrow(/Missing/);
      const emptyBun = archiveZip("empty-bun/readme.txt", Buffer.from("no bun\n"));
      const sourceAgain = readFileSync(join(root, "src.tar.gz"));
      writeFileSync(
        assetsPath,
        JSON.stringify({
          archgate: {
            "linux-arm64": {
              sourceUrl: "https://github.com/archgate/cli/archive/refs/tags/v0.63.0.tar.gz",
              sourceSha256: sha(sourceAgain),
              bunUrl: "https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-linux-aarch64.zip",
              bunSha256: sha(emptyBun),
              bunVersion: "1.4.5",
            },
          },
        }),
      );
      vi.stubGlobal("fetch", async (url: string) => {
        const body = url.includes("bun-v1.4.5") ? emptyBun : sourceAgain;
        return { ok: true, status: 200, arrayBuffer: async () => body };
      });
      prepareEnvironment();
      await expect(buildArmArchgate()).rejects.toThrow(/bun is not in the archive/);
    } finally {
      process.chdir(previous);
      delete process.env.PERSIST_TOOL_ASSETS;
    }
  });

  it("rejects a deno binary checksum mismatch and a version mismatch", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-provision-deno-"));
    temps.push(root);
    const runnerTemp = join(root, "temp");
    mkdirSync(runnerTemp);
    writeFileSync(join(root, "github-path"), "");
    writeFileSync(join(root, "github-env"), "");
    const platform = `${process.platform}-${process.arch}`;
    const denoBin = script('console.log("deno 0.0.0")');
    const denoZip = storedZip("deno", denoBin);
    const assetsPath = join(root, "tool-assets.json");
    const writeAssets = (binarySha256: string) => {
      writeFileSync(
        assetsPath,
        JSON.stringify({
          deno: {
            version: "2.9.9",
            [platform]: {
              url: "https://github.com/denoland/deno/releases/download/v2.9.9/deno.zip",
              sha256: sha(denoZip),
              binarySha256,
            },
          },
        }),
      );
    };
    writeAssets("b".repeat(64));
    vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, arrayBuffer: async () => denoZip }));
    process.env.EXPECTED_PLATFORM = platform;
    process.env.RUNNER_TEMP = runnerTemp;
    process.env.GITHUB_RUN_ID = "4";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.GITHUB_PATH = join(root, "github-path");
    process.env.GITHUB_ENV = join(root, "github-env");
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    await expect(provision("deno")).rejects.toThrow(/checksum mismatch/);
    writeAssets(sha(denoBin));
    await expect(provision("deno")).rejects.toThrow(/version mismatch/);
    delete process.env.PERSIST_TOOL_ASSETS;
  });

  it("installs a checksum-locked tar tool on every platform", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-tar-"));
    temps.push(root);
    const runnerTemp = join(root, "temp");
    mkdirSync(runnerTemp);
    const githubPath = join(root, "github-path");
    writeFileSync(githubPath, "");
    const pack = join(root, "pack");
    mkdirSync(pack);
    writeFileSync(join(pack, "archgate"), script('console.log("0.63.0")'), { mode: 0o755 });
    const archive = join(root, "archgate.tar.gz");
    run(["tar", "-czf", archive, "-C", pack, "archgate"], root);
    const bytes = readFileSync(archive);
    const platform = `${process.platform}-${process.arch}`;
    const assetsPath = join(root, "tool-assets.json");
    writeFileSync(
      assetsPath,
      JSON.stringify({
        archgate: {
          [platform]: {
            url: "https://github.com/archgate/cli/releases/download/v0.63.0/archgate.tar.gz",
            sha256: sha(bytes),
          },
        },
      }),
    );
    vi.stubGlobal("fetch", async () => ({ ok: true, status: 200, arrayBuffer: async () => bytes }));
    process.env.EXPECTED_PLATFORM = platform;
    process.env.RUNNER_TEMP = runnerTemp;
    process.env.GITHUB_RUN_ID = "6";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.GITHUB_PATH = githubPath;
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    prepareEnvironment();
    await installTarTool("archgate");
    expect(readFileSync(githubPath, "utf8")).toContain("persist-archgate-quality");
    delete process.env.PERSIST_TOOL_ASSETS;
  });

  it("rejects a missing archgate asset for this platform", async () => {
    const root = mkdtempSync(join(tmpdir(), "persist-provision-tools-"));
    temps.push(root);
    const assetsPath = join(root, "tool-assets.json");
    writeFileSync(assetsPath, JSON.stringify({ archgate: { version: "0.63.0" }, trivy: {} }));
    process.env.EXPECTED_PLATFORM = `${process.platform}-${process.arch}`;
    process.env.RUNNER_TEMP = root;
    process.env.GITHUB_RUN_ID = "5";
    process.env.GITHUB_RUN_ATTEMPT = "1";
    process.env.PERSIST_TOOL_ASSETS = assetsPath;
    if (`${process.platform}-${process.arch}` === "linux-arm64") {
      prepareEnvironment();
      await expect(buildArmArchgate()).rejects.toThrow(/Missing/);
    } else {
      await expect(provision("tools")).rejects.toThrow(/Missing archgate asset/);
    }
    delete process.env.PERSIST_TOOL_ASSETS;
  });
});
