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
const preview = process.argv.includes("--preview");
const offline = process.argv.includes("--offline");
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
  read("src/style.css"),
);
const app =
  "const shell=" +
  JSON.stringify(shell).replaceAll("<", "\\u003c") +
  ";\nconst licenseText=" +
  JSON.stringify(read("LICENSE")) +
  ";const bundled=" +
  JSON.stringify(preview || offline ? plugins : []).replaceAll("<", "\\u003c") +
  ";\n" +
  ["calculator", "engine", "format", "storage", "ui", "market", "plugin", "main"]
    .map((f) => read("src/" + f + ".mjs").replace(/^export /gm, ""))
    .join("\n;\n");
const html = shell.replace("/*APP*/", () => app);
fs.writeFileSync(
  preview ? "dist/Preview.html" : offline ? "dist/LingLong-Calc-Offline.html" : "dist/LingLong-Calc.html",
  html,
);
console.log(
  plugins.length + " plugins OK, HTML " + Buffer.byteLength(html) + " bytes",
);
