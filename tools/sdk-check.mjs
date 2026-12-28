// Build only reads the reviewed contract. Maintainers record updates explicitly.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import {operations} from "../src/engine.mjs";


const read=path=>fs.readFileSync(path,"utf8");
const json=path=>JSON.parse(read(path));
const sdk=json("sdk/capabilities.json");
const schema=json("sdk/schema.json");
const prompt=json("sdk/"+sdk.prompt);

const release="0.1.12";
assert.equal(sdk.version,release);
for(const path of ["src/settings.mjs","src/developer.mjs","sdk/SPEC.md","sdk/CHANGELOG.md","README.md"])
  assert(read(path).includes(release),"Review SDK version in "+path);
assert(read("src/developer.mjs").includes("sdk/"+sdk.prompt));
assert.deepEqual(schema.properties.api.enum,sdk.accepts);
assert.deepEqual(schema.$defs.layer.properties.shape.enum,sdk.supported.shapes);
assert.deepEqual(schema.properties.outputs.items.properties.settle.properties.mode.enum,sdk.supported.settlement);
const group=schema.properties.visual.oneOf.find(x=>x.properties.kind.const==="group");
assert.equal(group.properties.items.minItems,sdk.limits.groupMin);
assert.equal(group.properties.items.maxItems,sdk.limits.groupMax);
assert.ok(schema.properties.inputs.items.properties[sdk.supported.conditionalInverse]);
assert.equal(schema.$defs.layer.properties[sdk.supported.layerTranslation].maxLength,sdk.limits.layerText);
assert.equal(prompt.revision,sdk.revision);
assert.equal(prompt.api,sdk.api);
assert.deepEqual(operations,sdk.supported.operators);
assert.deepEqual(schema.properties.inputs.items.properties.control.properties.kind.enum,sdk.supported.controls);
assert.deepEqual(schema.$defs.layout.oneOf[1].properties.kind.enum,sdk.supported.layouts);
for(const lang of ["zh","en"])assert(prompt[lang].includes("SDK")&&prompt[lang].length<4000);
const files=["engine","layout","registry","format","plugin","capabilities","visual","sheet","developer"].map(k=>"src/"+k+".mjs")
  .concat(["capabilities.json","schema.json","SPEC.md","DESIGN.md","HANDOFF.md","CHANGELOG.md",sdk.prompt,"README.md","COMPONENTS.md","SECURITY.md","LOGIC.md","check.mjs"].map(k=>"sdk/"+k));
const snapshot={version:release,revision:sdk.revision,files:Object.fromEntries(files.map(path=>
  [path,createHash("sha256").update(read(path).replaceAll("\r\n","\n")).digest("hex")]))};
const path="sdk/lock.json";
if(process.argv[1]?.endsWith('sdk-check.mjs') && process.argv[2]==="--record") {
  if(fs.existsSync(path)) {
    const old=json(path);
    if(files.some(k=>k.startsWith("src/") && old.files[k]!==snapshot.files[k])) {
      assert(sdk.revision>old.revision && old.files["sdk/CHANGELOG.md"]!==snapshot.files["sdk/CHANGELOG.md"],
        "Review the API changes and update SDK notes and prompt revision first");
    }
  }
  fs.writeFileSync(path,JSON.stringify(snapshot,null,2)+"\n");
}
assert.deepEqual(json(path),snapshot,"SDK review required. See sdk/CHANGELOG.md");
console.log("SDK "+release+" verified");
