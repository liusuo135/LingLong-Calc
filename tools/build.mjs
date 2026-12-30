import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const read = (path) => readFileSync(path, "utf8");
const bundle = (files) => files.map((file) => read("src/" + file)).join("\n");
const css = bundle(["style.css", "workspace.css", "shop.css"]);
const js = bundle(
  [
    "storage",
    "locale",
    "calculator",
    "ui",
    "runtime",
    "workspace",
    "folders",
    "catalog",
    "market",
    "settings",
    "pwa",
    "main",
  ].map((f) => f + ".mjs"),
);
// Bundle only this reviewed preview. Market data cannot supply executable code.
const percentPreview = {
  ...JSON.parse(read("market/plugins/percent/manifest.json")),
  html: read("market/plugins/percent/index.html"),
  badges: JSON.parse(read("market/capabilities.json")),
};
const html = read("src/index.html")
  .replace("/*STYLE*/", () => css)
  .replace("/*APP*/", () => "const percentPreview=" +
    JSON.stringify(percentPreview).replaceAll("<", "\\u003c") + ";\n" + js);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/LingLong-Calc.html", html);
const hash = createHash("sha256").update(html);
for (const path of [
  "src/worker.js",
  "index.html",
  "manifest.webmanifest",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png",
])
  hash.update(readFileSync(path));
writeFileSync("sw.js", read("src/worker.js").replace("BUILD_ID", hash.digest("hex").slice(0, 16)));
console.log("LingLong-Calc.html", Buffer.byteLength(html), "bytes");
