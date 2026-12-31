// ZIP32, stored or raw DEFLATE. No filesystem extraction or remote lookups.
const localLimit = 128 * 1024 * 1024;
const crcTable = Uint32Array.from({length:256},(_,n)=>{
  for (let i=0;i<8;i++) n = (n>>>1) ^ ((n&1) ? 0xedb88320 : 0);
  return n;
});
function crc32(bytes) {
  let n = -1;
  for (const b of bytes) n = (n>>>8) ^ crcTable[(n^b)&255];
  return (n^-1)>>>0;
}
function requireLocal(ok, message) {
  if (!ok) throw new Error(message);
}
async function unpackLocal(file, maximum=localLimit) {
  const invalid = L("压缩包损坏或格式不支持","Invalid or unsupported archive");
  const sizeLimit=maximum/1048576;
  const limit = L("压缩包或解压内容超过 "+sizeLimit+" MiB，或条目超过 4096 个","Archive or contents exceed "+sizeLimit+" MiB or 4096 entries");
  requireLocal(file.size<=maximum,limit);
  const buffer = await file.arrayBuffer(), view = new DataView(buffer);
  const u16 = i=>view.getUint16(i,true), u32 = i=>view.getUint32(i,true);
  const decoder = new TextDecoder("utf-8",{fatal:true});
  const nameAt = (i,len)=>decoder.decode(new Uint8Array(buffer,i,len)).normalize("NFC");
  let end = buffer.byteLength-22;
  const min = Math.max(0,end-65535);
  while (end>=min && (u32(end)!==0x06054b50 || end+22+u16(end+20)!==buffer.byteLength)) end--;
  requireLocal(end>=min && !u32(end+4) && u16(end+8)===u16(end+10),invalid);
  const count = u16(end+10), start = u32(end+16);
  requireLocal(start+u32(end+12)===end,invalid);
  requireLocal(count<=4096,limit);
  const seen = new Set(), entries = [], files = new Map();
  let pos = start, total = 0;
  for (let i=0;i<count;i++) {
    requireLocal(pos+46<=end && u32(pos)===0x02014b50,invalid);
    const flags=u16(pos+8), method=u16(pos+10), crc=u32(pos+16);
    const packed=u32(pos+20), size=u32(pos+24), len=u16(pos+28), local=u32(pos+42);
    requireLocal(!(flags & ~0x80e) && (method===0 || method===8) && !u16(pos+34) &&
      (u16(pos+40)&0xf000)!==0xa000 && local+30<=start && u32(local)===0x04034b50 &&
      u16(local+6)===flags && u16(local+8)===method && u16(local+26)===len,invalid);
    const name = nameAt(pos+46,len), path = name.replace(/\/$/,"");
    requireLocal(nameAt(local+30,len)===name && !/[\\:\x00-\x1f]/.test(path) &&
      path.split("/").every(part=>part && part!=="." && part!=="..") && !seen.has(path),
      L("文件路径无效或重复","Invalid or duplicate path"));
    seen.add(path);
    const offset=local+30+len+u16(local+28);
    requireLocal(offset+packed<=start && (method || packed===size) &&
      ((flags&8) || (crc===u32(local+14) && packed===u32(local+18) && size===u32(local+22))),invalid);
    total+=size;
    requireLocal(total<=maximum,limit);
    entries.push({local,offset,packed,size,method,crc,name});
    pos+=46+len+u16(pos+30)+u16(pos+32);
  }
  requireLocal(pos===end,invalid);
  let previous=0;
  for (const {local,offset,packed,size,method,crc,name} of entries.sort((a,b)=>a.local-b.local)) {
    requireLocal(local>=previous,invalid);
    previous=offset+packed;
    const raw=new Uint8Array(buffer,offset,packed);
    let bytes;
    if (method===8) {
      bytes=new Uint8Array(size);
      const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      let used=0;
      try {
        for (;;) {
          const {done,value}=await reader.read();
          if (done) break;
          requireLocal(used+value.length<=size,invalid);
          bytes.set(value,used);
          used+=value.length;
        }
        requireLocal(used===size,invalid);
      } finally { await reader.cancel().catch(()=>{}); }
    }
    else bytes=raw.slice();
    requireLocal(crc32(bytes)===crc,invalid);
    if (!name.endsWith("/") && !name.startsWith("__MACOSX/")) files.set(name,bytes.buffer);
  }
  return files;
}

async function readLocal(file) {
  requireLocal(/\.(llcalc|zip)$/i.test(file.name),L("请选择 .llcalc 或 .zip 文件","Choose a .llcalc or .zip file"));
  let files=await unpackLocal(file);
  // Download services may wrap one package plus notes in a ZIP. Never recurse.
  if (/\.zip$/i.test(file.name) && !(files.has("manifest.json") && files.has("index.html"))) {
    const paths=[...files.keys()].filter(path=>/\.llcalc$/i.test(path) && !path.split("/").pop().startsWith("._"));
    requireLocal(paths.length<=1,L("ZIP 内有多个插件，请解压后多选导入。","Multiple plugins found. Extract the ZIP and select the packages together."));
    if (paths.length) {
      const inner=new Blob([files.get(paths[0])]);
      files.clear();
      files=await unpackLocal(inner);
    }
  }
  requireLocal(files.has("manifest.json") && files.has("index.html"),
    L("压缩包根目录需要 manifest.json 和 index.html","Root manifest.json and index.html required"));
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const html=decoder.decode(files.get("index.html"));
  requireLocal(html.trim(),L("入口页面为空","Empty index.html"));
  let manifest;
  try { manifest=JSON.parse(decoder.decode(files.get("manifest.json"))); }
  catch { throw Error(L("manifest.json 格式错误","Malformed manifest.json")); }
  files.delete("manifest.json");
  files.delete("index.html");
  const {id,name,version,author,category,platforms,capabilities,description,details,changes,icon}=manifest || {};
  const text=v=>typeof v==="string" && v.trim();
  const bilingual=v=>text(v?.zh) && text(v?.en);
  const list=v=>Array.isArray(v) && v.every(text) && new Set(v).size===v.length;
  const [groups,icons,labels]=await localMetadata();
  const line=(parseDirectory([groups,icons]).allNodes.get(category) || directory?.allNodes.get(category))?.line;
  const checks={id:text(id) && /^[a-z0-9][a-z0-9._-]*$/.test(id),name:bilingual(name),
    version:text(version) && versionPattern.test(version),author:text(author),category:line?.length===3,
    platforms:list(platforms) && platforms.length && platforms.every(k=>labels[k]?.group==="platform"),
    capabilities:list(capabilities) && capabilities.every(k=>labels[k]?.group==="capability"),
    description:bilingual(description),details:details===undefined || bilingual(details),
    changes:changes===undefined || bilingual(changes)};
  const errors=Object.keys(checks).filter(k=>!checks[k]);
  requireLocal(!errors.length,L("缺失或无效的字段：","Missing or invalid fields: ")+errors.join(", "));
  const badges=Object.fromEntries([...platforms,...capabilities].map(k=>[k,labels[k]]));
  const categoryPath=line.map(({id,name,en,d,ink})=>({id,name,en,d,ink}));
  return {id,name,version,author,category,platforms,capabilities,description,details,changes,
    icon:iconPath(icon),html,files,badges,categoryPath,source:"local"};
}

function checkLocal(p,old) {
  requireLocal(!busy(p.id),L("该插件正在安装","Installation in progress"));
  if (!old) return;
  requireLocal(old.source==="local",L("与已安装的市场插件 ID 冲突","ID conflicts with a marketplace plugin"));
  requireLocal(old.policy!=="pin" && newer(p,old),L("版本已锁定或导入版本不高于当前版本","Version pinned or not newer"));
}
async function importLocalFiles(files) {
  const batch=Array.from(files);
  // A dialog opened while the system picker was up must not discard the selection.
  while (dialog.open) await new Promise(resolve=>dialog.addEventListener("close",resolve,{once:true}));
  for (const [i,file] of batch.entries()) {
    const closed=new Promise(resolve=>dialog.addEventListener("close",resolve,{once:true}));
    dialog.returnValue="";
    await previewLocal(file,i+1,batch.length);
    await closed;
    if (dialog.returnValue==="stop" || dialog.open) break;
  }
}
async function previewLocal(file,index,count) {
  drawer(false);
  const title=L("本地导入","Local import")+(count>1 ? " · "+index+"/"+count : "");
  const filename=count>1 ? '<p style="overflow-wrap:anywhere">'+esc(file.name)+'</p>' : "";
  const cancel=btn("close",count>1 ? L("跳过","Skip") : L("取消","Cancel"),"","soft")+
    (index<count ? btn("stopLocal",L("全部取消","Cancel all"),"","soft") : "");
  const failure=err=>pop(title,filename+"<p>"+esc(err.message)+"</p>"+(count>1 ? cancel : ""));
  pop(title,L("<p>正在检查插件包…</p>","<p>Checking package…</p>"));
  const marker=dialog.lastElementChild;
  try {
    const p=await readLocal(file);
    if (!dialog.open || !marker.isConnected) return;
    requireLocal(storeReady,L("本地存储不可用","Local storage unavailable"));
    const old=installed.get(p.id);
    checkLocal(p,old);
    const labels=keys=>keys.map(k=>esc(L(p.badges[k].zh,p.badges[k].en))).join(" · ");
    pop(title,filename+"<h3>"+esc(pluginName(p))+"</h3><p>"+esc(p.author)+" · "+
      (old ? "v"+esc(old.version)+" → " : "")+"v"+esc(p.version)+"</p><p>"+
      esc(p.categoryPath.map(labelOf).join(" › "))+"</p><p>"+esc(L(p.description.zh,p.description.en))+"</p><p>"+
      labels(p.platforms)+"</p><p>"+L("声明能力：","Capabilities: ")+(labels(p.capabilities)||L("无","None"))+
      "</p><p>"+L("请仅安装可信来源的插件。","Only install plugins you trust.")+'</p><div class="bar">'+
      btn("confirmLocal",old ? L("更新","Update") : L("安装","Install"),"","primary")+
      cancel+"</div>");
    const confirm=$('[data-do="confirmLocal"]');
    dialog.addEventListener("close",()=>{confirm.onclick=null;},{once:true});
    confirm.onclick=async()=>{
      confirm.disabled=true;
      try {
        let conflict;
        await packages("readwrite",store=>{
          const req=store.get(p.id);
          req.onsuccess=()=>{
            const current=req.result;
            try {
              checkLocal(p,current);
              requireLocal(current?.version===old?.version,L("安装状态已变化，请重试","Installation changed. Retry."));
            } catch(err) { conflict=err; return; }
            store.put({...p,policy:current?.policy || "global",disabled:current?.disabled || false});
          };
          return req;
        });
        if (conflict) throw conflict;
        await restorePackages();
        if (confirm.isConnected && dialog.open) dialog.close();
        notifyPackages();
        toast(pluginName(p)+L(" 已安装"," installed"));
      } catch(err) { failure(err); }
    };
  } catch(err) {
    if (dialog.open && marker.isConnected) failure(err);
  }
}
// Keep the picker attached across native file selection and sidebar redraws.
// iOS may restore focus before the file list is populated.
let pendingPicker;
function pickFiles(multiple, receive) {
  pendingPicker?.();
  const picker=document.createElement("input");
  picker.type="file";
  picker.multiple=multiple;
  picker.hidden=true;
  document.body.append(picker);
  const controller=new AbortController(), {signal}=controller;
  let batch, timer;
  function cleanup() {
    clearTimeout(timer);
    controller.abort();
    picker.remove();
    pendingPicker=null;
  }
  pendingPicker=cleanup;
  function collect() {
    if (signal.aborted) return;
    if (!batch && picker.files.length) batch=Array.from(picker.files);
    if (!batch || document.hidden) return;
    cleanup();
    receive(batch);
  }
  function resume() {
    if (signal.aborted) return;
    clearTimeout(timer);
    let remaining=40;
    function check() {
      collect();
      if (!signal.aborted && !document.hidden && remaining-- > 0)
        timer=setTimeout(check,remaining>30 ? 100 : 500);
    }
    timer=setTimeout(check,0);
  }
  picker.addEventListener("input",collect,{signal});
  picker.addEventListener("change",collect,{signal});
  picker.addEventListener("cancel",()=>{ if (picker.files.length || batch) collect(); else cleanup(); },{signal});
  window.addEventListener("focus",resume,{signal});
  window.addEventListener("pageshow",resume,{signal});
  document.addEventListener("visibilitychange",resume,{signal});
  picker.click();
  resume();
}
function chooseLocal() {
  // Unfiltered picker keeps unknown extensions selectable on iOS.
  pickFiles(true,importLocalFiles);
}

// Delegate to the document because sidebar renders replace the button.
function clearLocalDrop() {
  $(".localDrop.ready")?.classList.remove("ready");
}
function onLocalDrag(event) {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  const target= !dialog.open && event.target.closest?.(".localDrop");
  if (event.type==="drop") {
    clearLocalDrop();
    if (target) importLocalFiles(event.dataTransfer.files);
    return;
  }
  if (target) target.classList.add("ready");
  else clearLocalDrop();
  event.dataTransfer.dropEffect=target ? "copy" : "none";
}
for (const type of ["dragenter","dragover","drop"]) document.addEventListener(type,onLocalDrag);
document.addEventListener("dragleave",event=>{
  const target=event.target.closest?.(".localDrop");
  if (target && !target.contains(event.relatedTarget)) clearLocalDrop();
});
window.addEventListener("dragend",clearLocalDrop);
window.addEventListener("blur",clearLocalDrop);

async function localMetadata() {
  const packed=Uint8Array.from(atob("LOCAL_METADATA"),c=>c.charCodeAt(0));
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
