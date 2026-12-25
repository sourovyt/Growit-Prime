import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Binary files (icons, provider logos, sounds) are stored in the repo as
// base64 text under assets-binary/ so they can travel through text-only
// tooling. This script restores them to their real paths before a build.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = join(root, "assets-binary");
let restored = 0;
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (entry.endsWith(".b64")) {
      const rel = relative(srcRoot, full).slice(0, -4);
      const dest = join(root, rel);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, Buffer.from(readFileSync(full, "utf8"), "base64"));
      restored += 1;
    }
  }
}
walk(srcRoot);
console.log(`[assets] restored ${restored} binary files`);
