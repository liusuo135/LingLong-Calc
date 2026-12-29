import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=name=>JSON.parse(readFileSync(new URL("../market/"+name+".json",import.meta.url),"utf8"));
const icons=read("icons");
const ids=new Set(), used=new Set(), totals=[0,0,0];
function inspect(group,depth=0){
  assert.ok(Object.keys(group).length);
  const siblings=new Set();
  for(const [label,row] of Object.entries(group)){
    assert.ok(label.trim() && !label.includes("/") && row.en.trim());
    assert.match(row.id,/^[a-z0-9_.-]+$/);
    assert(!ids.has(row.id),row.id);
    ids.add(row.id);
    if(!depth)assert.match(row.color,/^#[a-f0-9]{6}$/i);
    assert(Object.hasOwn(icons,row.icon),row.icon);
    const path=icons[row.icon];
    assert.match(path,/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/);
    assert(!siblings.has(path),"Duplicate sibling icon: "+label);
    siblings.add(path);
    used.add(row.icon);
    totals[depth]++;
    if(depth<2)inspect(row.children,depth+1);
    else assert.equal(row.children,undefined);
  }
}
inspect(read("categories"));
assert.equal(used.size,Object.keys(icons).length);
assert.deepEqual(totals,[35,201,529]);
console.log("PASS",totals,"categories,",used.size,"icons");
