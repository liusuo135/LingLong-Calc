const promptURL="https://raw.githubusercontent.com/liusuo135/LingLong-Calc/main/sdk/prompts/v3.json";
let syncingPrompt=false;
function developerPanel() {
  const modes=L(["新建","修改","修复","审核","贡献"],["Create","Modify","Repair","Review","Contribute"]);
  return '<div id="dev"><div class="row"><small id="revision"></small>'+
    btn("promptSync",L("检查更新","Check updates"),"recent","soft")+'</div>'+
    '<label>'+L("任务","Task")+'<select id="task">'+modes.map((x,i)=>'<option value="'+i+'">'+x+'</option>').join("")+'</select></label>'+
    '<select id="sample" aria-label="'+L("参考插件","Reference plugin")+'"><option value="">'+L("使用最小样板","Minimal example")+'</option>'+
    Object.values(state.installed).map(p=>'<option value="'+p.id+'">'+esc(local(p).name)+'</option>').join("")+'</select>'+
    '<textarea id="goal" rows="3" placeholder="'+L("描述需求或粘贴错误报告","Requirements or error report")+'"></textarea>'+
    btn("copyPrompt",L("复制完整提示词","Copy prompt"),"copy","primary")+
    '<details><summary>'+L("预览提示词","Preview prompt")+'</summary><textarea id="preview" rows="9" readonly></textarea></details>'+
    '<p>'+L("规则来自 GitHub，每天首次进入时检查。需求和插件仅在本机拼接。复制前请检查敏感信息。","Rules sync from GitHub once daily on entry. Prompts are assembled locally. Review before sharing.")+'</p>'+
    '<h3>'+L("本地验证","Local validation")+'</h3><input type="file" id="draftFile" accept=".llcalc,.json">'+
    '<textarea id="draftJSON" rows="4" placeholder="'+L("或粘贴插件 JSON","Or paste plugin JSON")+'"></textarea>'+
    '<button class="soft" id="tryDrawing">'+L("载入电阻绘图样板","Load resistor example")+'</button> '+
    btn("validatePlugin",L("校验并预览","Validate and preview"),"code","soft")+'<div id="report"></div><small id="feedback" role="status"></small></div>';
}
function startDeveloper() {
  if(state.rules?.revision<builtInPrompt.revision) {state.rules=null;state.promptTime=0;}
  const dev=$("#dev");
  $("#tryDrawing").onclick=()=>{
    if($("#draftJSON").value.trim()&&!confirm(L("替换当前草稿？","Replace the current draft?"))) return;
    $("#draftJSON").value=JSON.stringify(resistorDemo,null,2);
    checkDraft();
    $("#report").scrollIntoView({block:"nearest"});
  };
  dev.addEventListener("input",e=>{
    if(e.target.id==="draftJSON") $("#report").replaceChildren();
    renderPrompt();
  });
  $("#draftFile").onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    if(file.size>65536) {$("#report").textContent=L("文件过大","File too large");return;}
    const text=await file.text();
    if(dev.isConnected){$("#draftJSON").value=text;checkDraft();}
  };
  renderPrompt();
  if(!portable && Date.now()-(state.promptTime||0)>86400000) syncPrompt();
}
function renderPrompt() {
  if(!$("#dev")) return;
  const doc=state.rules||builtInPrompt;
  const rules=L(doc.zh,doc.en);
  $("#revision").textContent="SDK 0.1.8 · API 2 · r"+doc.revision+" · "+(state.rules?"GitHub":L("内置","Built-in"));
  const paths=Object.entries(taxonomy).map(([k,v])=>k+"/"+Object.keys(v.children).join("|"));
  const example=installed($("#sample").value);
  const reference=example ? ["Reference plugin:",JSON.stringify(example)]:[];
  $("#preview").value=[rules[4+Number($("#task").value)],...rules.slice(0,4),
    "Icons: "+allowed.join(", "),"Categories (parent/child|child):",...paths,
    "API 2 · Spec 2 example:",JSON.stringify(samplePlugin),...reference,L("用户需求","Requirements"),$("#goal").value].join("\n");
}
async function syncPrompt(manual=false) {
  if(syncingPrompt) return;
  syncingPrompt=true;
  const node=$("#feedback");
  try {
    const d=decodeJSON(await fetchBytes(promptURL,48000));
    keys(d,["revision","spec","zh","en"]);
    must(d.spec===2 && Number.isSafeInteger(d.revision) && d.revision>=(state.rules||builtInPrompt).revision);
    for(const rows of [d.zh,d.en]) {strings(rows,4000);must(rows.length===9);}
    state.rules=d;state.promptTime=Date.now();await save();renderPrompt();
    if(manual) node.textContent=L("规则已同步","Rules synced");
  } catch {node.textContent=L("未能同步，继续使用本机规则","Sync unavailable. Using local rules.");}
  finally {syncingPrompt=false;}
}
async function copyDeveloper(action) {
  const area=$(action==="copyPrompt"?"#preview":"#report textarea");
  const node=$("#feedback");
  try {await navigator.clipboard.writeText(area.value);node.textContent=L("已复制","Copied");}
  catch {if(area.closest("details")) area.closest("details").open=true;area.select();node.textContent=L("请手动复制","Copy selected text manually");}
}
function checkDraft() {
  const report=$("#report");
  try {
    const raw=$("#draftJSON").value;
    must(new TextEncoder().encode(raw).length<=65536,L("文件过大","File too large"));
    const p=local(validate(JSON.parse(raw)));
    must(p.spec===2,L("新插件须使用规范 2","New plugins require spec 2"));
    must(p.paths.every(path=>validPath(path)),L("请使用标准一级和二级分类","Use standard category paths"));
    must(!p.tests[0].error,L("首例须为成功算例","First test must succeed"));
    const {ctx}=solve(p,p.tests[0].in);
    report.innerHTML='<h3>'+esc(p.name)+' · '+p.tests.length+L(" 项通过"," tests passed")+'</h3>'+networkNote(p)+
      [...p.inputs,...p.outputs].map(f=>'<p>'+esc(f.label)+' · '+esc(formatMeasure(ctx[f.id],f).text+" "+f.unit)+'</p>').join("")+
      btn("installDraft",L("导入此插件","Import plugin"),"plus","primary");
  } catch(e) {
    report.innerHTML='<textarea readonly rows="3">'+esc(localError(e.message))+'</textarea>'+btn("copyReport",L("复制错误报告","Copy report"),"copy","soft");
  }
}
