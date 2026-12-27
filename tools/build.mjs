import fs from "node:fs";
import { validate } from "../src/engine.mjs";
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
const order = ["percent", "pythagoras", "amazon-ads"];
const bundled = order.map((id) => plugins.find((p) => p.id === id));
if (bundled.includes(undefined)) throw Error("缺少样板");
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.json", JSON.stringify(plugins));
const preview = process.argv.includes("--preview");
const shell = read("src/index.html").replace("/*STYLE*/", () =>
  read("src/style.css"),
);
const app =
  "const shell=" +
  JSON.stringify(shell).replaceAll("<", "\\u003c") +
  ";\nconst licenseText=" +
  JSON.stringify(read("LICENSE")) +
  ";const bundled=" +
  JSON.stringify(preview ? plugins : bundled).replaceAll("<", "\\u003c") +
  ";\n" +
  ["calculator", "engine", "storage", "ui", "market", "plugin", "main"]
    .map((f) => read("src/" + f + ".mjs").replace(/^export /gm, ""))
    .join("\n;\n");
const html = shell.replace("/*APP*/", () => app);
fs.writeFileSync(
  preview ? "dist/Preview.html" : "dist/LingLong-Calc.html",
  html,
);
console.log(
  plugins.length + " plugins OK, HTML " + Buffer.byteLength(html) + " bytes",
);
