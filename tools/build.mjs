import { gzipSync } from "node:zlib";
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
    "manager",
    "local",
    "backup",
    "market",
    "settings",
    "pwa",
    "main",
  ].map((f) => f + ".mjs"),
);
// A compact offline snapshot keeps first-run imports independent of the market.
const offlineMetadata = gzipSync(JSON.stringify(
  ["categories","icons","capabilities"].map(name=>JSON.parse(read("market/"+name+".json"))),
  (key,value)=>key==="keywords" ? undefined : value
)).toString("base64");
const html = read("src/index.html")
  .replace("/*STYLE*/", () => css)
  .replace("/*APP*/", () => js.replace("LOCAL_METADATA",offlineMetadata));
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
