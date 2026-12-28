// Offline, no plugins are imported as JavaScript.
import fs from "node:fs";
import {validate,solve} from "../src/engine.mjs";
import {validPath} from "../src/registry.mjs";
const taxonomy=JSON.parse(fs.readFileSync(new URL("categories.json",import.meta.url)));
const read=file=>{
  if(fs.statSync(file).size>65536)throw Error("Maximum 65536 bytes");
  return JSON.parse(fs.readFileSync(file,"utf8"));
};
try {
  const [mode,...args]=process.argv.slice(2);
  if(!mode)throw Error("node sdk/check.mjs file.llcalc [values.json] OR --pack output.llcalc part1.json part2.json");
  const pack=mode==="--pack",file=pack?args.shift():mode;
  let data;
  if(pack){
    data=Object.create(null);
    for(const part of args) for(const [k,v] of Object.entries(read(part))){
      if(Object.hasOwn(data,k))throw Error("Duplicate key "+k);
      data[k]=v;
    }
  } else data=read(file);
  const raw=JSON.stringify(data);
  if(Buffer.byteLength(raw)>65536)throw Error("Package too large");
  const p=validate(data);
  if(file.split(/[\\/]/).pop()!==p.id+".llcalc"||p.api!==3||p.tests[0].error||
     !p.paths.every(path=>validPath(path,taxonomy))) throw Error("Check filename, API 3, first test and registered three-level category paths");
  const values=!pack&&args.length?read(args[0]):p.tests[0].in;
  if(Object.keys(values).some(k=>!p.inputs.some(f=>f.id===k)))throw Error("Unknown input");
  const {ctx,issues}=solve(p,values);
  if(issues.length)throw Error(issues.join(" / "));
  if(pack)fs.writeFileSync(file,raw,{flag:"wx"});
  console.log(JSON.stringify({id:p.id,testsPassed:p.tests.length,ctx},null,2));
} catch(e) {
  console.error("Invalid:",e.message);
  process.exitCode=1;
}
