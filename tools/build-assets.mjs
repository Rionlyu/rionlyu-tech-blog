import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { build, transform } from "esbuild";
import { gzip } from "pako";
import { compressible, digest, media, pierogiFiles, validateDuck } from "./check-assets.mjs";

const root = process.cwd();
const sourceDirectory = path.join(root, "web/assets/src");
const outputDirectory = path.join(root, "web/assets/dist");
const manifest = {};

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });

async function emit(logicalName, content) {
  const extension = path.extname(logicalName);
  const base = path.basename(logicalName, extension);
  const fileName = `${base}.${digest(content)}${extension}`;
  await writeFile(path.join(outputDirectory, fileName), content);
  if (compressible(logicalName)) {
    const compressed = gzip(content, { level: 9 });
    // RFC 1952 reserves 255 for an unknown OS. Normalizing that metadata keeps
    // the pure-JavaScript compressed output identical on every build host.
    compressed[9] = 255;
    await writeFile(path.join(outputDirectory, `${fileName}.gz`), compressed);
  }
  manifest[logicalName] = fileName;
}

async function bundleScript(logicalName, input) {
  const result = await build({
    entryPoints: [path.join(sourceDirectory, input)],
    bundle: true,
    write: false,
    minify: true,
    format: "iife",
    platform: "browser",
    target: ["es2022"],
    legalComments: "none",
  });
  await emit(logicalName, result.outputFiles[0].contents);
}

const cssResult = await build({
  entryPoints: [path.join(sourceDirectory, "site.css")],
  bundle: true,
  write: false,
  minify: true,
  target: ["es2022"],
  legalComments: "none",
});
await emit("site.css", cssResult.outputFiles[0].contents);
await bundleScript("titles.js", "titles.js");
await bundleScript("contact.js", "contact.js");

const duck = await readFile(path.join(sourceDirectory, "duck-icon.svg"));
validateDuck(duck.toString("utf8"));
await emit("duck-icon.svg", duck);
await emit("favicon.svg", await readFile(path.join(sourceDirectory, "favicon.svg")));

for (const name of media) await emit(name, await readFile(path.join(sourceDirectory, name)));
const blot = await readFile(path.join(sourceDirectory, "blot.css"), "utf8");
const css = blot.replace(/url\((roman|italic)\.woff2\)/g, (_, face) => `url(${manifest[`${face}.woff2`]})`);
await emit("blot.css", (await transform(css, { loader: "css", minify: true, target: "es2022" })).code);
await bundleScript("blot.js", "blot.js");

// The export is already bundled. Only the font URLs depend on this build.
const pierogi = path.join(sourceDirectory, "pierogi");
for (const name of pierogiFiles) await emit(name, await readFile(path.join(pierogi, name)));
const styles = await readFile(path.join(pierogi, "pierogi.css"), "utf8");
await emit("pierogi.css", styles.replace(/url\(\s*(["']?)(pierogi-(?:display|text|mono)\.woff2)\1\s*\)/g,
  (_, quote, font) => `url(${manifest[font]})`));
await copyFile(path.join(pierogi, "index.html"), path.join(outputDirectory, "pierogi.html"));

const sortedManifest = Object.fromEntries(Object.entries(manifest).sort(([left], [right]) => left.localeCompare(right)));
await writeFile(path.join(outputDirectory, "manifest.json"), `${JSON.stringify(sortedManifest, null, 2)}\n`);
