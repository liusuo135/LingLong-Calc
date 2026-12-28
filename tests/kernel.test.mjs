import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validate,solve,graphNumber} from "../src/engine.mjs";
import {verifyRegistry,validPath} from "../src/registry.mjs";
const file=p=>JSON.parse(readFileSync(p));
const plugin=()=>file("plugins/percent.llcalc");
test("API 3 validates unused branches and bounds every loop",()=>{
  const p=plugin();
  p.outputs[0].expr=["if",["lt",0,"total"],["/",["fold",5,0,["+","$acc","$i"]],"total"],0];
  p.tests=[{in:{total:20},out:{ratio:.5}},{in:{total:0},out:{ratio:0}}];
  validate(p);
  for(const x of [["if",1,0,"undefined"],["fold",513,0,"$i"],["fold",10,0,["fold",2,0,1]],"$acc",["eval","part"]]){
    p.outputs[0].expr=x;assert.throws(()=>validate(p));
  }
  assert.equal(graphNumber(["if",0,["/",1,0],["pow",3,2]],{}),9);
});
test("cyclic dependencies, duplicate leaves and fake permissions fail",()=>{
  const p=plugin();
  p.inputs[0].control={kind:"number",visible:"total"};
  assert.throws(()=>validate(p));
  for(const layout of [{kind:"stack",children:["part","part"]},{kind:"iframe",children:["total"]}])
    assert.throws(()=>validate({...plugin(),layout}));
  assert.throws(()=>validate({...plugin(),files:["upload"]}));
  assert.throws(()=>validate({...plugin(),paths:["数学/基础数学/新增/第四级"]}));
  const legacy={...plugin(),paths:["数学/基础数学"]};
  assert.throws(()=>validate(legacy));
  assert.equal(validate(legacy,{restoreLegacy:true}).id,"percent");
});
test("generic vector protocol and form fallback",()=>{
  const p=validate(file("plugins/pythagoras.llcalc"));
  assert.equal(p.diagram,undefined);
  const ctx=solve(p,{a:3,b:4}).ctx;
  const coords=p.visual.layers[0].coords.map(x=>graphNumber(x,ctx));
  assert.equal(coords[4]-coords[0],190);
  assert.equal(coords[3]-coords[1],142.5);
  assert.throws(()=>validate({...p,visual:{...p.visual,pins:[{field:"unknown",x:0,y:0}]}}));
});
test("only official depth-three paths and safe vector icons",()=>{
  const r=verifyRegistry(file("dist/index.json").registry);
  assert(validPath("工程/电子/电阻",r.groups));
  assert(!validPath("工程/电子/电阻/a",r.groups));
  r.icons.business='M0 0" onclick="x';
  assert.throws(()=>verifyRegistry(r));
});
