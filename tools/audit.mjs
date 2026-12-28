// Check the planning documents against the shipped category registry.
// Deliberately independent from the build: scenarios never become market entries.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path, import.meta.url),"utf8");
const table = JSON.parse(read("sdk/categories.json"));
const paths = new Set(Object.entries(table).flatMap(([name,node])=>
  Object.keys(node.children).map(child=>name+"/"+child)));
function rows(doc, heading) {
  const text = read(doc).split("## "+heading+"\n")[1].split("\n## ")[0];
  return text.split("\n").filter(line=>line.startsWith("|")).slice(2)
    .map(line=>line.split("|").slice(1,-1).map(s=>s.trim()));
}
const counts = new Map();
const names = new Set();
const seen = new Set();
for (const [group, child, ...cases] of rows("docs/archive/SCENARIOS.md","场景明细")) {
  const key = group+"/"+child;
  assert(paths.has(key) && !seen.has(key), "重复或未知分类 "+key);
  seen.add(key);
  assert(cases.length>=3 && cases.length<=5, "请列出 3–5 个场景 "+key);
  for(const cell of cases) {
    const match = /^(.+)（(.+)）$/.exec(cell);
    assert(match && !names.has(match[1]), "重复或无效场景 "+cell);
    names.add(match[1]);
    const tags = match[2].split("、");
    assert.equal(tags.length,new Set(tags).size,cell);
    for(const tag of tags) {
      if(!counts.has(tag)) counts.set(tag,{n:0,groups:new Set()});
      const count=counts.get(tag);
      count.n++;
      count.groups.add(group);
    }
  }
}
assert.deepEqual(seen,paths,"分类表与场景表不一致");
console.log(Object.keys(table).length+" 个一级分类，"+seen.size+" 个二级分类，"+names.size+" 个场景");
const actual = [...counts].map(([name,c])=>[name,String(c.n),String(c.groups.size)]);
console.table(actual.sort((a,b)=>b[1]-a[1]));
const expected = rows("docs/archive/PLATFORM.md","能力矩阵").map(row=>row.slice(0,3));
assert.deepEqual(actual.sort(),expected.sort(),"请更新能力矩阵");
