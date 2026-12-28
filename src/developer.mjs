const sdkHome=project+"/tree/main/sdk";
const promptURL=new URL("../sdk/prompts/v4.json",officialFeed).href;
let syncingPrompt=false;
function developerPanel() {
  return '<div id="dev"><div class="row"><small id="revision"></small>'+
    btn("promptSync",L("检查更新","Check updates"),"recent","soft")+'</div>'+
    '<p>'+L("复制通用提示词给 AI，再告诉它你要计算什么。","Copy the prompt into your AI and describe the calculation.")+'</p>'+
    '<p><a target="_blank" rel="noopener noreferrer" href="'+sdkHome+'">'+L("阅读 SDK","Read SDK")+
    ' ↗</a>　<a href="'+new URL("./LingLong-SDK.zip",officialFeed).href+'">'+L("下载完整 SDK","Download SDK")+' ↓</a></p>'+
    '<textarea id="goal" rows="2" placeholder="'+L("可选 · 描述需求","Optional requirements")+'"></textarea>'+
    btn("copyPrompt",L("复制通用提示词","Copy prompt"),"copy","primary")+
    '<details><summary>'+L("预览提示词","Preview prompt")+'</summary><textarea id="preview" rows="8" readonly></textarea></details>'+
    '<p>'+L("每天检查一次 GitHub 规则，需求只在本机拼接。","Rules sync daily. Requirements stay on this device.")+'</p>'+
    '<h3>'+L("本地验证","Local validation")+'</h3><input type="file" id="draftFile" accept=".llcalc,.json">'+
    '<textarea id="draftJSON" rows="4" placeholder="'+L("或粘贴插件 JSON","Or paste plugin JSON")+'"></textarea>'+
    btn("validatePlugin",L("校验并预览","Validate and preview"),"code","soft")+'<div id="report"></div><small id="feedback" role="status"></small></div>';
}
function startDeveloper() {
  if(state.rules?.api!==3||state.rules.revision<builtInPrompt.revision){state.rules=null;state.promptTime=0;}
  const dev=$("#dev");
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
  $("#revision").textContent="SDK 0.1.11 · API 3 · r"+doc.revision+" · "+(state.rules?"GitHub":L("内置","Built-in"));
  $("#preview").value=[L(doc.zh,doc.en),sdkHome,$("#goal").value].join("\n");
}
async function syncPrompt(manual=false) {
  if(syncingPrompt) return;
  syncingPrompt=true;
  const node=$("#feedback");
  try {
    const d=decodeJSON(await fetchBytes(promptURL,48000));
    keys(d,["revision","api","zh","en"]);
    must(d.api===3&&Number.isSafeInteger(d.revision)&&d.revision>=(state.rules||builtInPrompt).revision);
    strings([d.zh,d.en],4000);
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
    must(p.paths.every(path=>validPath(path)),L("请从分类表选择完整三级路径","Choose a registered three-level path"));
    must(!p.tests[0].error,L("首例须为成功算例","First test must succeed"));
    const {ctx}=solve(p,p.tests[0].in);
    report.innerHTML='<h3>'+esc(p.name)+' · '+p.tests.length+L(" 项通过"," tests passed")+'</h3>'+networkNote(p)+
      [...p.inputs,...p.outputs].map(f=>'<p>'+esc(f.label)+' · '+esc(formatMeasure(ctx[f.id],f).text+" "+f.unit)+'</p>').join("")+
      btn("installDraft",L("导入此插件","Import plugin"),"plus","primary");
  } catch(e) {
    report.innerHTML='<textarea readonly rows="3">'+esc(localError(e.message))+'</textarea>'+btn("copyReport",L("复制错误报告","Copy report"),"copy","soft");
  }
}
