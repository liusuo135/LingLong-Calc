import test from "node:test";
import assert from "node:assert/strict";
import { Calculator } from "../src/calculator.mjs";
import { validate, solve, compare } from "../src/engine.mjs";
import fs from "node:fs";
const load = (id) =>
  validate(JSON.parse(fs.readFileSync("plugins/" + id + ".llcalc", "utf8")));
for (const [seq, expected] of [
  ["2+3×4=", "20"],
  ["200+10%=", "220"],
  ["200−10%=", "180"],
  ["200×10%=", "20"],
  ["0.1+0.2=", "0.3"],
  ["6÷0=", "错误"],
  ["1+2==", "5"],
  ["3+×4=", "12"],
  ["6±×2=", "-12"],
  ["2..2+1=", "3.2"],
]) {
  test(seq, () => {
    const c = new Calculator();
    for (const k of seq) c.press(k);
    assert.equal(c.value, expected);
    c.press("AC");
    assert.equal(c.value, "0");
  });
}
test("百分比与零分母", () => {
  const p = load("percent");
  assert.equal(solve(p, { part: 25, total: 100 }).ctx.ratio, 0.25);
  assert.ok(solve(p, { part: 1, total: 0 }).issues.length);
});
test("反求与冲突", () => {
  const p = load("pythagoras");
  assert.equal(solve(p, { a: 3, c: 5 }).ctx.b, 4);
  assert.equal(solve(p, { a: 3, b: 4 }).ctx.area, 6);
  assert.ok(solve(p, { a: 3, b: 4, c: 6 }).issues.length);
  assert.ok(solve(p, { a: 4, c: 2 }).issues.length);
});
test("广告联动与缺少总销售额", () => {
  const p = load("amazon-ads");
  const { ctx: c } = solve(p, { cost: 100, sales: 500, margin: 30 });
  assert.deepEqual(
    [c.acos, c.roas, c.roi, c.profit, c.tacos],
    [0.2, 5, 0.5, 50, null],
  );
});
test("拒绝未知字段、脚本和循环", () => {
  const p = load("percent");
  assert.throws(() => validate({ ...p, script: "test" }));
  for (const expr of [["eval", "part"], "ratio", ["+", 1, "unknown"]]) {
    p.outputs[0].expr = expr;
    assert.throws(() => validate(p));
  }
});
test("按数值比较版本", () => assert.ok(compare("1.10.0", "1.9.9") > 0));

import { formatMeasure } from "../src/format.mjs";
import { indexEntry, validateIndex } from "../src/engine.mjs";
test("图形保留两位且仅在舍入时标记约等于", () => {
  const edge = x => formatMeasure(x, {}, true).text;
  assert.equal(edge(5), "= 5");
  assert.equal(edge(4.5), "= 4.5");
  assert.equal(edge(Math.sqrt(20)), "≈ 4.47");
  assert.equal(edge(1.005), "≈ 1.01");
  assert.equal(edge(0.00001234), "≈ 1.23×10⁻⁵");
  assert.equal(edge(1e-10), "= 1×10⁻¹⁰");
});
test("完整值与插件精度、百分比单位", () => {
  const result = formatMeasure(Math.sqrt(20), {});
  assert.equal(result.text, "≈ 4.472136");
  assert.equal(result.raw, String(Math.sqrt(20)));
  assert.equal(formatMeasure(0.125, { unit: "%" }).text, "12.5");
  assert.equal(formatMeasure(1/3, { digits: 3 }).text, "≈ 0.333");
  assert.equal(formatMeasure(null, {}).text, "—");
});
test("市场元数据拒绝重复、越界、非法标识与附加脚本", () => {
  const p = indexEntry(load("percent"), 90, "a".repeat(64));
  const index = items => validateIndex({format: 2, items});
  assert.equal(index([p])[0].name, "百分比计算");
  assert.equal("tests" in p, false);
  assert.throws(() => index([p, p]));
  for (const bad of [{id:"../ab"}, {id:["abc"]}, {size:65537},
    {sha256:"wrong"}, {url:"evil"}, {script:"bad"}, {icon:"unknown"}])
    assert.throws(() => index([{...p, ...bad}]));
});

import { convertUnit, unitChoice } from "../src/engine.mjs";
import { validPath } from "../src/registry.mjs";
import { readFileSync } from "node:fs";
test("各插件独立换算长度、面积、温度、百分比",()=>{
  const p=load("pythagoras");
  const field=p.inputs[0], area=p.outputs[0];
  assert.equal(convertUnit(1,unitChoice(field,"in"),unitChoice(field,"mm")),25.4);
  assert.equal(convertUnit(6,unitChoice(area,"cm²"),unitChoice(area,"mm²")),600);
  assert.equal(convertUnit(0,{unit:"C",scale:1,offset:273.15},{unit:"K",scale:1}),273.15);
  const r=load("percent").outputs[0];
  assert.equal(convertUnit(25,unitChoice(r,"%"),unitChoice(r,"×")),0.25);
});
test("新规范禁止漏报单位和翻译，兼容旧包",()=>{
  const p=load("percent");
  delete p.inputs[0].fixed;
  assert.throws(()=>validate(p));
  p.inputs[0].fixed="quantity";
  p.en.labels.pop();
  assert.throws(()=>validate(p));
  p.api=1; delete p.layout;delete p.visual;delete p.table;delete p.spec;delete p.en;delete p.network;
  for(const f of [...p.inputs,...p.outputs]) {delete f.units;delete f.fixed;}
  assert.equal(validate(p).id,"percent");
});
test("联网插件校验权限和元数据",()=>{
  const p=load("percent");
  p.network={mode:"optional",url:"https://example.org/data",field:"total",path:["value"],ttl:3600,purpose:"读取总数",purposeEn:"Read total"};
  validate(p);
  const row=indexEntry(p,100,"0".repeat(64));
  assert.equal(validateIndex({format:2,items:[row]})[0].network.mode,"optional");
  for(const bad of [{mode:"offline"},{mode:"auto"},{url:"http://example.org/"},{url:"https://user@example.org/"},{url:"https://127.0.0.1/data"},{path:[]},{ttl:0},{field:"other"},{script:"x"}])
    assert.throws(()=>validate({...p,network:{...p.network,...bad}}));
});
test("分类 ID 唯一，一级二级路径稳定",()=>{
  const cats=JSON.parse(readFileSync(new URL("../sdk/categories.json",import.meta.url)));
  const ids=Object.values(cats).flatMap(c=>[c.id,...Object.values(c.children).map(k=>k.id)]);
  assert.equal(ids.length,new Set(ids).size);
  assert.ok(validPath("数学/几何学/平面几何",cats));
  assert.ok(!validPath("数学/几何学",cats));
  assert.ok(!validPath("数学/空",cats));
});

import { categoryIndex } from "../src/registry.mjs";
test("空市场保留标准分类，过滤未注册路径，跨类按 ID 去重", () => {
  const table = JSON.parse(readFileSync(new URL("../sdk/categories.json",import.meta.url)));
  const empty = categoryIndex(table, []);
  assert.equal(empty.get("").children.length,22);
  assert.equal(empty.size,1+22+113+137);
  assert.equal(empty.get("物理/力学").ids.size,0);
  const index = categoryIndex(table, [
    {id:"a",paths:["物理/力学/运动学","物理/光学/几何光学","额外/光学/示例"]},
    {id:"b",paths:["物理/光学/几何光学"]},
  ]);
  assert.deepEqual([...index.get("物理").ids],["a","b"]);
  assert.equal(index.has("额外/光学"),false);
  assert.equal(index.get("物理/光学").ids.size,2);
});
