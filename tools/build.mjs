import "./sdk-check.mjs";
import {execFileSync} from "node:child_process";
const repository=process.env.GITHUB_REPOSITORY||"liusuo135/LingLong-Calc";
if(!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository))throw Error("Invalid repository");
import fs from "node:fs";
import { createHash } from "node:crypto";
import { validate, indexEntry, validateIndex } from "../src/engine.mjs";
const read = (f) => fs.readFileSync(f, "utf8");
import {validPath,verifyRegistry} from "../src/registry.mjs";
const taxonomy=JSON.parse(read("sdk/categories.json"));
const categoryIcons=JSON.parse(read("sdk/icons.json"));
for(const item of Object.values(taxonomy)) {
  if(!/^#[a-f0-9]{6}$/i.test(item.color)) throw Error(item.id);
  for(const row of [item,...Object.values(item.children)]) {
    if(!/^M[0-9a-zA-Z., -]+$/.test(categoryIcons[row.icon])) throw Error(row.id);
  }
}
const builtInPrompt=JSON.parse(read("sdk/prompts/v4.json"));
const releases=JSON.parse(read("market/releases.json"));
verifyRegistry({groups:taxonomy,icons:categoryIcons});
const plugins = fs
  .readdirSync("plugins")
  .filter((f) => f.endsWith(".llcalc"))
  .map((file) => {
    const raw = read("plugins/" + file);
    if (Buffer.byteLength(raw) > 65536) throw Error(file + " 超过 64 KiB");
    const p = validate(JSON.parse(raw));
    if(p.api!==3||p.spec!==2 || !p.paths.every(x=>validPath(x,taxonomy))) throw Error(file+" 需要双语、单位、联网声明及标准分类");
    if (p.tests[0].error) throw Error("首例必须是正常算例");
    if (file !== p.id + ".llcalc") throw Error("文件名须匹配 ID");
    return p;
  });
if (process.argv.length > 2) throw Error("仅构建标准版，请运行 node tools/build.mjs");
fs.mkdirSync("dist/packages", { recursive: true });
// Keep first upload stable. A rebuild without a version change never moves a plugin.
const today=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Taipei"});
let changed=false;
for(const {id,version} of plugins){
  const last=releases[id];
  if(last?.version===version)continue;
  const next=1+Math.max(-1,...Object.values(releases).map(x=>x.updateOrder??x.order));
  releases[id]={first:last?.first??today,order:last?.order??next,updated:today,updateOrder:next,version};
  changed=true;
}
if(changed)fs.writeFileSync("market/releases.json",JSON.stringify(releases,null,2)+"\n");
const index = { format: 2, registry:{groups:taxonomy,icons:categoryIcons},releases, items: plugins.map(p => {
  const data = JSON.stringify(p);
  fs.writeFileSync("dist/packages/" + p.id + ".llcalc", data);
  return indexEntry(p, Buffer.byteLength(data),
    createHash("sha256").update(data).digest("hex"));
}) };
validateIndex(index);
if (Buffer.byteLength(JSON.stringify(index)) > 4000000) throw Error("目录超过 4 MB");
fs.writeFileSync("dist/index.json", JSON.stringify(index, null, 2) + "\n");
const shell = read("src/index.html").replace("/*STYLE*/", () =>
  read("src/style.css") + "\n" + read("src/workspace.css") + "\n" + read("src/shop.css") + "\n" + read("src/visual.css"),
);
const app =
  "const repository="+JSON.stringify(repository)+";\n"+
  "let {taxonomy,categoryIcons,builtInPrompt}="+JSON.stringify({taxonomy,categoryIcons,builtInPrompt}).replaceAll("<","\\u003c")+";\n"+
  "const shell=" +
  JSON.stringify(shell).replaceAll("<", "\\u003c") +
  ";\nconst licenseText=" +
  JSON.stringify(read("LICENSE")) +
  ";\n" +
  ["calculator", "engine", "format", "storage","registry","locale","capabilities","developer", "ui", "queue", "market", "settings", "layout","visual", "sheet", "plugin", "workspace", "folders", "pwa", "main"]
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

execFileSync("python3",["tools/pack-sdk.py"],{stdio:"inherit"});
