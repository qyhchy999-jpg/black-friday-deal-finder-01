// Black Friday deal finder, entry program (Node 22, standard library only).
// The site is this directory's app/ folder: plain static files a browser
// opens at app/index.html (ES modules, CSS, no build step), its 42 deals
// held in its own data.js. Nothing the site runs, styles or shows loads
// over the network; each deal links out to its store. This program hands
// the entry in: it copies app/ and screenshots/ from beside this file to
// /output and writes /output/dossier.json, the summary the judge reads
// (the screenshots, the first load's files and bytes, and the source),
// built with the vendored make.fun library. Leave
// vendor/makefun-frontend.ts as it is: the scorer requires dossier.json
// to be byte for byte what its own copy writes.
//
// Serve the site locally with `node serve.ts`, then open
// http://localhost:8080. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The deals in app/data.js were read on 28 November 2026 (check time
// 2026-11-28T16:30:00Z, recorded on every deal) and run through Cyber
// Monday, 30 November; this program does not re-fetch them, so a build
// from the same inputs is byte for byte the same build.

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  APP_PATH_MAX_BYTES,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from "./vendor/makefun-frontend.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "app"), join(out, "app"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files and directories in app/ or 16 MiB of
// app files: app/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path
  // with the cap it is over, and exit 1. The grader keeps a run's output
  // from you, so a local run (above) is where you read this before you
  // submit.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals, in my own words ----
//
// `allRefusals` lists every reason buildDossier would refuse `dir` under
// `caps`, one line each, where buildDossier itself stops at the first: a
// cap ("cap:") with the path over it and what was measured, or another
// rule a file breaks ("rule:"). It reads only directory listings and each
// screenshot's first 8 bytes.

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string, found: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`rule: ${shown} cannot be read`);
    return [];
  }
}

function checkApp(dir: string, caps: DossierCaps, found: string[]): void {
  const appDir = join(dir, "app");
  const maxEntries = caps.app_max_files ?? Infinity;
  const maxBytes = caps.app_max_bytes ?? Infinity;
  const maxPath = caps.app_path_max_bytes ?? APP_PATH_MAX_BYTES;
  if (!isDir(appDir)) {
    found.push("rule: app/ is missing or not a directory (the site is a directory of static files, its index.html at its root)");
    return;
  }
  const files: { path: string; bytes: number }[] = [];
  let entries = 0;
  const stack = [""];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const listing = readDir(rel === "" ? appDir : join(appDir, rel), rel === "" ? "app/" : `app/${rel}/`, found);
    for (const e of listing) {
      const path = rel === "" ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > maxPath) {
        found.push(`cap: app/${path} is a path of ${Buffer.byteLength(path).toLocaleString("en-US")} bytes (max ${maxPath.toLocaleString("en-US")})`);
      }
      entries++;
      const st = lstatSync(join(appDir, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) files.push({ path, bytes: st.size });
      else found.push(`rule: app/${path} is a symbolic link or special file (app/ holds plain files and directories only)`);
    }
  }
  if (entries > maxEntries) {
    found.push(`cap: app/ has ${entries.toLocaleString("en-US")} files and directories (max ${maxEntries.toLocaleString("en-US")})`);
  }
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  if (total > maxBytes) {
    const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `app/${f.path} (${f.bytes.toLocaleString("en-US")} bytes)`);
    found.push(`cap: app/'s files come to ${total.toLocaleString("en-US")} bytes (max ${maxBytes.toLocaleString("en-US")}); the largest: ${largest.join(", ")}`);
  }
  const index = files.find((f) => f.path === "index.html");
  if (index === undefined) {
    found.push("rule: app/index.html is missing (the page a browser opens, at app/'s root)");
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    found.push(`cap: app/index.html is ${index.bytes.toLocaleString("en-US")} bytes (max ${INDEX_HTML_MAX_BYTES.toLocaleString("en-US")})`);
  }
}

function checkScreenshots(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, "screenshots");
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push("rule: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)");
    return;
  }
  const shots = readDir(shotsDir, "screenshots/", found)
    .filter((e) => e.isFile() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push("rule: screenshots/ holds no image (the first by name is the cover)");
  if (shots.length > maxShots) {
    found.push(`cap: screenshots/ has ${shots.length.toLocaleString("en-US")} files (max ${maxShots.toLocaleString("en-US")}): ${shots.join(", ")}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`rule: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      found.push(`cap: screenshots/${name} is ${bytes.toLocaleString("en-US")} bytes (max ${maxShotBytes.toLocaleString("en-US")})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, "r");
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      found.push(`rule: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

function allRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  checkApp(dir, caps, found);
  checkScreenshots(dir, caps, found);
  return found;
}

// What main.ts prints on stderr when buildDossier refuses: every refusal
// allRefusals finds, then buildDossier's own words.
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = allRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still
    // name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? "1 reason" : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join("\n");
}
