import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validate,solve,sheetTotals,decimalSum,splitAmount,reverseValue} from "../src/engine.mjs";
import {parseCells} from "../src/sheet.mjs";
const load=file=>JSON.parse(readFileSync(new URL("../"+file,import.meta.url)));
const ad=validate(load("plugins/amazon-ads.llcalc"));
const drawing=validate(load("sdk/resistor.json"));
test("SDK reference packages and old API",()=>{
  for(const file of ["sdk/example.json","sdk/interactive.json","plugins/pythagoras.llcalc"])validate(load(file));
  assert.throws(()=>validate({...ad,api:1}));
  assert.throws(()=>validate({...ad,visual:undefined}));
  assert.throws(()=>validate({...ad,visual:{kind:"none",reason:" "}}));
  const simple=structuredClone(ad);delete simple.layout;validate({...simple,visual:{kind:"none",reason:"text only"}});
});
test("typed drawing, no image or handlers, palette and numeric bindings",()=>{
  const layer={shape:"circle",args:[90,80,40],edit:"a",bind:{index:2,field:"a",scale:2,offset:5}};
  const check=l=>validate({...drawing,visual:{...drawing.visual,layers:[...drawing.visual.layers,l]}});
  check(layer);
  for(const patch of [{shape:"image"},{shape:"script"},{onclick:"x"},{fill:"url(x)"},{fill:"data:image/png"},
    {edit:"r"},{palette:["#ffffff","#111111"]},{bind:{...layer.bind,index:3}},{bind:{...layer.bind,field:"missing"}},
    {shape:"path",args:[],path:"M0 0<script>"}]) assert.throws(()=>check({...layer,...patch}));
  assert.throws(()=>validate({...drawing,visual:{...drawing.visual,layers:Array(97).fill(layer)}}));
  assert.equal(solve(drawing,{a:4,b:7}).ctx.r,470);
  assert.ok(solve(drawing,{a:0.5,b:0}).issues.length);
});
test("explicit reverse calculation checks round trip before writing",()=>{
  assert.equal(reverseValue(ad,{sales:500},0.35),175);
  for(const [values,x] of [[{},0.2],[{sales:0},0.2],[{sales:500},2],[{sales:-1},0.1]])
    assert.equal(reverseValue(ad,values,x),null);
  for(const inverse of [["*","acos","cost"],"sales","missing"])assert.throws(()=>validate({...ad,visual:{...ad.visual,inverse}}));
  assert.equal(reverseValue({...ad,visual:{...ad.visual,inverse:"acos"}},{sales:500},0.4),null);
});
test("bounded decimal settlement and signed cent conservation",()=>{
  assert.equal(decimalSum([0.1,0.2]),0.3);
  assert.deepEqual(splitAmount(10,3),[3.34,3.33,3.33]);
  assert.deepEqual(splitAmount(-10,3),[-3.34,-3.33,-3.33]);
  for(const [mode,want] of Object.entries({halfUp:-1.01,halfEven:-1,floor:-1.01,ceil:-1,trunc:-1})){
    const q=structuredClone(ad);
    q.outputs[3].settle.mode=mode;
    assert.equal(solve(q,{sales:2,margin:0,cost:1.005}).ctx.profit,want);
  }
});
test("paste is bounded, preserves blanks, rejects partially invalid data",()=>{
  const parse=s=>parseCells(s,ad.inputs.slice(0,3),200);
  assert.deepEqual(parse("0\t\t3\r\n1\t2"),[{cost:0,sales:null,total:3},{cost:1,sales:2}]);
  for(const text of ["1\t2\t3\t4","3\n-1","1\n=1+1","1\n".repeat(201)])assert.throws(()=>parse(text));
});
test("ratios use totals, dependent outputs use per-row settled sums",()=>{
  const rows=[{sales:100,cost:20},{sales:900,cost:90},{}];
  const {total}=sheetTotals(ad,rows,{margin:30});
  assert.equal(total.acos,0.11);
  assert.equal(total.profit,190);
  const fractions=sheetTotals(ad,Array(2).fill({sales:1.005,cost:1}),{margin:100}).total;
  assert.equal(fractions.profit,0.02);
  assert.equal(fractions.roi,0.01);
  assert.equal(sheetTotals(ad,[...rows,{cost:4}],{}).total.acos,null);
});
