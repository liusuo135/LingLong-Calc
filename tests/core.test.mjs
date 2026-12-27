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
