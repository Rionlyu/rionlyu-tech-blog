import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { gunzipSync } from "node:zlib";

const root = process.cwd();

export const media = ["roman.woff2", "italic.woff2", "tissue.wasm", "marrow.webp", "muscle.webp", "veil.webp", "voices.mp3", "glass.mp3", "blot.jpg"];
export const pierogiFonts = ["pierogi-display.woff2", "pierogi-text.woff2", "pierogi-mono.woff2"];
export const pierogiFiles = ["pierogi.js", "pierogi.jpg", "pierogi.svg", ...pierogiFonts];
export const compressible = name => /\.(?:svg|js|css|wasm)$/.test(name);

export function validateDuck(source) {
  const lower = source.toLowerCase();
  for (const forbidden of ["<script", "<image", "<foreignobject", "<iframe", "<object", "<use", "href=", "onload=", "javascript:"]) {
    if (lower.includes(forbidden)) throw new Error(`duck SVG contains forbidden content: ${forbidden}`);
  }
  const checksum = createHash("sha256").update(source).digest("hex");
  const expected = "dada0715179ef9cfc6467993c37509b312ad2c68f0b1e958885e1c2f2dc1c7a1";
  if (checksum !== expected) {
    throw new Error(`duck SVG checksum ${checksum} does not match pinned Noto asset ${expected}`);
  }
}

export function digest(content) {
  return createHash("sha256").update(content).digest("hex").slice(0, 12);
}

async function checkBuiltAssets() {
  const source = await readFile(path.join(root, "web/assets/src/duck-icon.svg"), "utf8");
  validateDuck(source);
  const manifestPath = path.join(root, "web/assets/dist/manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const required = ["site.css", "titles.js", "contact.js", "duck-icon.svg", "favicon.svg", "blot.css", "blot.js", ...media,
    "pierogi.css", ...pierogiFiles];
  for (const logicalName of required) {
    const fileName = manifest[logicalName];
    if (!fileName) throw new Error(`asset manifest is missing ${logicalName}`);
    const content = await readFile(path.join(root, "web/assets/dist", fileName));
    if (!fileName.includes(digest(content))) throw new Error(`${fileName} does not contain its content hash`);
    if (!compressible(logicalName)) continue;
    const compressed = await readFile(path.join(root, "web/assets/dist", `${fileName}.gz`));
    if (compressed[9] !== 255) throw new Error(`${fileName}.gz records a host-specific gzip OS`);
    if (!gunzipSync(compressed).equals(content)) throw new Error(`${fileName}.gz does not expand to the fingerprinted asset`);
  }
  const dist = path.dirname(manifestPath);
  const css = await readFile(path.join(dist, manifest["pierogi.css"]), "utf8");
  for (const font of pierogiFonts) {
    if (!css.includes(`url(${manifest[font]})`) || css.includes(font)) throw new Error(`Invalid Pierogi font URL: ${font}`);
  }
  const template = await readFile(path.join(dist, "pierogi.html"));
  const sourceTemplate = await readFile(path.join(root, "web/assets/src/pierogi/index.html"));
  if (!template.equals(sourceTemplate)) throw new Error("Stale Pierogi template");
  const html = new TextDecoder("utf-8", { fatal: true }).decode(template);
  for (const token of ["@@ORIGIN@@", "@@CSS@@", "@@JS@@", "@@CARD@@", "@@ICON@@"]) {
    if (!html.includes(token)) throw new Error(`Pierogi template is missing ${token}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  await checkBuiltAssets();
}
