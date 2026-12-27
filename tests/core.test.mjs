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
