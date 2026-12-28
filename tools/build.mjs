import fs from "node:fs";
import { createHash } from "node:crypto";
import { validate, indexEntry, validateIndex } from "../src/engine.mjs";
const read = (f) => fs.readFileSync(f, "utf8");
const plugins = fs
  .readdirSync("plugins")
  .filter((f) => f.endsWith(".llcalc"))
  .map((file) => {
    const raw = read("plugins/" + file);
    if (Buffer.byteLength(raw) > 65536) throw Error(file + " 超过 64 KiB");
    const p = validate(JSON.parse(raw));
    if (p.tests[0].error) throw Error("首例必须是正常算例");
    if (file !== p.id + ".llcalc") throw Error("文件名须匹配 ID");
    return p;
  });
if (process.argv.length > 2) throw Error("仅构建标准版，请运行 node tools/build.mjs");
fs.mkdirSync("dist/packages", { recursive: true });
const index = { format: 2, items: plugins.map(p => {
  const data = JSON.stringify(p);
  fs.writeFileSync("dist/packages/" + p.id + ".llcalc", data);
  return indexEntry(p, Buffer.byteLength(data),
    createHash("sha256").update(data).digest("hex"));
}) };
validateIndex(index);
if (Buffer.byteLength(JSON.stringify(index)) > 4000000) throw Error("目录超过 4 MB");
fs.writeFileSync("dist/index.json", JSON.stringify(index, null, 2) + "\n");
const shell = read("src/index.html").replace("/*STYLE*/", () =>
  read("src/style.css") + "\n" + read("src/workspace.css") + "\n" + read("src/shop.css"),
);
const app =
  "const shell=" +
  JSON.stringify(shell).replaceAll("<", "\\u003c") +
  ";\nconst licenseText=" +
  JSON.stringify(read("LICENSE")) +
  ";\n" +
  ["calculator", "engine", "format", "storage", "ui", "market", "settings", "plugin", "workspace", "folders", "pwa", "main"]
    .map((f) => read("src/" + f + ".mjs").replace(/^export /gm, ""))
    .join("\n;\n");
const html = shell.replace("/*APP*/", () => app);
fs.writeFileSync("dist/LingLong-Calc.html", html);
console.log(
  plugins.length + " plugins OK, HTML " + Buffer.byteLength(html) + " bytes",
);
const worker = read("src/worker.js");
const hash = createHash("sha256").update(html).update(worker);
for (const file of ["index.html","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png"])
  hash.update(fs.readFileSync(file));
fs.writeFileSync("sw.js",worker.replace("BUILD_ID",hash.digest("hex").slice(0,16)));
