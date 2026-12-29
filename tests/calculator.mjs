import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const Calculator=runInNewContext(readFileSync("src/calculator.mjs","utf8")+"\nCalculator",{L:zh=>zh});
for (const [keys,result] of [
  ["1+1=","2"], ["0.1+0.2=","0.3"], ["20−3=","17"], ["9×8=","72"], ["6÷4=","1.5"],
  ["12+7==","26"], ["200+10%=","220"], ["200×10%=","20"], ["5±+2=","-3"],
  ["1÷0=","错误"], ["1÷0=3+4=","7"], ["2+×4=","8"]
]) {
  const calc=new Calculator();
  for (const k of keys) calc.press(k);
  assert.equal(calc.value,result,keys);
}
console.log("PASS calculator");
