import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";

const SING_BOX_VERSION = "1.12.24";
const TARGET_ASSETS = {
  "aarch64-apple-darwin": {
    archive: `sing-box-${SING_BOX_VERSION}-darwin-arm64.tar.gz`,
    binName: "sing-box",
    outName: "sing-box-aarch64-apple-darwin",
    isZip: false,
  },
  "x86_64-apple-darwin": {
    archive: `sing-box-${SING_BOX_VERSION}-darwin-amd64.tar.gz`,
    binName: "sing-box",
    outName: "sing-box-x86_64-apple-darwin",
    isZip: false,
  },
  "x86_64-pc-windows-msvc": {
    archive: `sing-box-${SING_BOX_VERSION}-windows-amd64.zip`,
    binName: "sing-box.exe",
    outName: "sing-box-x86_64-pc-windows-msvc.exe",
    isZip: true,
  },
};

function defaultHostTargets() {
  if (process.platform === "darwin") {
    return process.arch === "arm64" ? ["aarch64-apple-darwin"] : ["x86_64-apple-darwin"];
  }
  if (process.platform === "win32") {
    return ["x86_64-pc-windows-msvc"];
  }
  return [];
}

function parseTargetsArg(argv) {
  const idx = argv.indexOf("--targets");
  if (idx >= 0 && argv[idx + 1]) {
    return argv[idx + 1]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return defaultHostTargets();
}

// Upstream publishes no checksum file, but GitHub computes a SHA-256
// digest for every release asset and exposes it through the releases API.
// That digest is the verification source: if it is missing or malformed,
// or the downloaded archive does not match it, fail closed and do not
// extract or bundle anything.
async function fetchExpectedArchiveSha256(archiveName) {
  const apiUrl = `https://api.github.com/repos/SagerNet/sing-box/releases/tags/v${SING_BOX_VERSION}`;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "growit-prime-fetch-sing-box",
  };
  // Optional, avoids unauthenticated API rate limits in CI when provided.
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const resp = await fetch(apiUrl, { headers });
  if (!resp.ok) {
    throw new Error(`Failed to fetch sing-box release metadata ${apiUrl}: HTTP ${resp.status}`);
  }
  const release = await resp.json();
  const asset = (release.assets ?? []).find((a) => a.name === archiveName);
  const digest = typeof asset?.digest === "string" ? asset.digest.trim().toLowerCase() : "";
  const match = /^sha256:([0-9a-f]{64})$/.exec(digest);
  if (!match) {
    throw new Error(
      `No SHA-256 digest published for ${archiveName} in sing-box v${SING_BOX_VERSION}; refusing to use an unverified binary`
    );
  }
  return match[1];
}

function stampMatches(stampPath) {
  if (!existsSync(stampPath)) return false;
  // Stamp format: "<version> <archive-sha256>". Older stamps without a
  // hash do not count, so a previously unverified binary is refetched
  // and verified once.
  const parts = readFileSync(stampPath, "utf8").trim().split(/\s+/);
  return parts[0] === SING_BOX_VERSION && /^[0-9a-f]{64}$/.test(parts[1] ?? "");
}

async function fetchBinaryForTarget(target, binDir) {
  const spec = TARGET_ASSETS[target];
  if (!spec) {
    throw new Error(`Unsupported sing-box target triple: ${target}`);
  }
  const destPath = join(binDir, spec.outName);
  const stampPath = join(binDir, `.sing-box-version-${target}`);
  if (
    existsSync(destPath) &&
    statSync(destPath).size > 1024 * 1024 &&
    stampMatches(stampPath)
  ) {
    console.log(`[sing-box] already present and verified (v${SING_BOX_VERSION}): ${destPath}`);
    return;
  }

  const expectedSha256 = await fetchExpectedArchiveSha256(spec.archive);
  const url = `https://github.com/SagerNet/sing-box/releases/download/v${SING_BOX_VERSION}/${spec.archive}`;
  console.log(`[sing-box] downloading ${url}`);
  const resp = await fetch(url, { redirect: "follow" });
  if (!resp.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${resp.status}`);
  }
  const finalHost = new URL(resp.url).hostname.toLowerCase();
  if (
    finalHost !== "github.com" &&
    finalHost !== "objects.githubusercontent.com" &&
    finalHost !== "release-assets.githubusercontent.com"
  ) {
    throw new Error(`sing-box download redirected to untrusted host: ${finalHost}`);
  }
  const bytes = Buffer.from(await resp.arrayBuffer());
  const actualSha256 = createHash("sha256").update(bytes).digest("hex");
  if (actualSha256 !== expectedSha256) {
    throw new Error(
      `SHA-256 mismatch for ${spec.archive}: expected ${expectedSha256}, got ${actualSha256}; refusing to extract`
    );
  }
  console.log(`[sing-box] SHA-256 verified for ${spec.archive}`);
  const tmpDir = join(binDir, `.tmp-${target}`);
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  const archivePath = join(tmpDir, spec.archive);
  writeFileSync(archivePath, bytes);

  try {
    if (spec.isZip) {
      if (process.platform === "win32") {
        try {
          execFileSync("tar", ["-xf", archivePath, "-C", tmpDir], { stdio: "inherit" });
        } catch {
          execFileSync(
            "powershell",
            [
              "-NoProfile",
              "-Command",
              `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${archivePath.replaceAll("'", "''")}', '${tmpDir.replaceAll("'", "''")}')`,
            ],
            { stdio: "inherit" }
          );
        }
      } else {
        execFileSync("unzip", ["-oq", archivePath, "-d", tmpDir], { stdio: "inherit" });
      }
    } else {
      execFileSync("tar", ["-xzf", archivePath, "-C", tmpDir], { stdio: "inherit" });
    }
    const innerFolder = spec.archive.replace(/(\.tar\.gz|\.zip)$/, "");
    const extracted = join(tmpDir, innerFolder, spec.binName);
    if (!existsSync(extracted)) {
      throw new Error(`Expected binary not found in archive: ${extracted}`);
    }
    const stagingPath = `${destPath}.tmp-${process.pid}`;
    copyFileSync(extracted, stagingPath);
    if (!spec.isZip) {
      chmodSync(stagingPath, 0o755);
    }
    renameSync(stagingPath, destPath);
    writeFileSync(stampPath, `${SING_BOX_VERSION} ${expectedSha256}\n`, "utf8");
    console.log(`[sing-box] ready (v${SING_BOX_VERSION}): ${destPath}`);
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const targets = parseTargetsArg(process.argv.slice(2));
  if (targets.length === 0) {
    console.log("[sing-box] no targets to fetch on this platform");
    return;
  }
  const binDir = resolve(process.cwd(), "src-tauri", "binaries");
  mkdirSync(binDir, { recursive: true });
  for (const target of targets) {
    await fetchBinaryForTarget(target, binDir);
  }
  if (process.platform === "darwin") {
    const arm64Bin = join(binDir, "sing-box-aarch64-apple-darwin");
    const x64Bin = join(binDir, "sing-box-x86_64-apple-darwin");
    const arm64Stamp = join(binDir, ".sing-box-version-aarch64-apple-darwin");
    const x64Stamp = join(binDir, ".sing-box-version-x86_64-apple-darwin");
    const universalBin = join(binDir, "sing-box-universal-apple-darwin");
    const arm64Ready = existsSync(arm64Bin) && stampMatches(arm64Stamp);
    const x64Ready = existsSync(x64Bin) && stampMatches(x64Stamp);
    if (arm64Ready && x64Ready) {
      const universalTmp = `${universalBin}.tmp-${process.pid}`;
      execFileSync("lipo", ["-create", "-output", universalTmp, arm64Bin, x64Bin], {
        stdio: "inherit",
      });
      chmodSync(universalTmp, 0o755);
      renameSync(universalTmp, universalBin);
      console.log(`[sing-box] ready (v${SING_BOX_VERSION}): ${universalBin}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
