// Capture the empty shell before boot, never the live DOM or the user's inputs.
const portableHTML="<!doctype html>\n"+document.documentElement.outerHTML;
let resetting=false;
const backupMax=512*1024*1024;
const backupNames=()=>({
  html:L("便携版 HTML","Portable HTML"),plugins:L("已安装插件","Installed plugins"),
  favorites:L("收藏夹","Favorites"),preferences:L("偏好设置","Preferences")
});
function backupPanel() {
  const row=(label,attr)=>'<label class="prefRow">'+label+'<input type="checkbox" '+attr+'></label>';
  return '<details class="prefBox backupMenu"><summary class="prefRow">'+L("数据导出","Export data")+ico("more")+'</summary>'+
    Object.entries(backupNames()).map(([key,label])=>row(label,'data-backup="'+key+'"')).join("")+
    row(L("全选","Select all"),'id="allBackup"')+
    btn("exportData",L("导出 ZIP","Export ZIP"),"backup","primary","",true)+'</details>'+
    '<div class="prefBox">'+btn("importData",L("数据导入","Import data"),"fileImport","nav")+'</div>'+
    L("<p>自动识别备份 ZIP、收藏夹和偏好设置。插件仅备份安装包，不含插件存档和标签会话。</p>",
      "<p>Import a backup ZIP, favorites or preferences. Plugin backups include packages only. Saved plugin data and tabs are excluded.</p>")+
    '<div class="resetGroup" role="group" aria-label="'+L("恢复出厂设置","Factory reset")+'">'+
    btn("resetData",L("恢复出厂设置","Factory reset"),"","resetButton")+
    '<label><input type="checkbox" id="erasePlugins">'+L("同时卸载全部插件","Also uninstall all plugins")+'</label></div>';
}
dialog.addEventListener("change",({target})=>{
  if (!target.matches("#allBackup,[data-backup]")) return;
  const boxes=all("[data-backup]"), master=$("#allBackup");
  if (target===master) boxes.forEach(b=>b.checked=master.checked);
  const count=boxes.filter(b=>b.checked).length;
  master.checked=count===boxes.length;
  master.indeterminate=count>0 && count<boxes.length;
  $('[data-do="exportData"]').disabled=!count;
});

// ZIP32 store mode. Use the same CRC and reader as local installation.
function archive(entries) {
  const parts=[], records=[], encoder=new TextEncoder();
  let offset=0, central=0;
  for (const [path,data] of entries) {
    const name=encoder.encode(path);
    const bytes=typeof data==="string" ? encoder.encode(data) : new Uint8Array(data);
    const header=new DataView(new ArrayBuffer(30));
    header.setUint32(0,0x04034b50,true);
    header.setUint16(4,20,true);
    header.setUint16(6,0x800,true);
    header.setUint16(12,33,true);
    header.setUint32(14,crc32(bytes),true);
    header.setUint32(18,bytes.length,true);
    header.setUint32(22,bytes.length,true);
    header.setUint16(26,name.length,true);
    const record=new DataView(new ArrayBuffer(46));
    record.setUint32(0,0x02014b50,true);
    record.setUint16(4,20,true);
    new Uint8Array(record.buffer,6,26).set(new Uint8Array(header.buffer,4));
    record.setUint32(42,offset,true);
    parts.push(header,name,bytes);
    records.push(record,name);
    offset+=30+name.length+bytes.length;
    central+=46+name.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,entries.length,true);
  end.setUint16(10,entries.length,true);
  end.setUint32(12,central,true);
  end.setUint32(16,offset,true);
  return new Blob([...parts,...records,end],{type:"application/zip"});
}
function pluginArchive(p) {
  const {id,name,version,author,category,platforms,capabilities,description,details,changes,icon}=p;
  const manifest={id,name,version,author,category,platforms,capabilities:p.permissionDemo ? [] : capabilities,description,details,changes,icon};
  return archive([["manifest.json",JSON.stringify(manifest)],["index.html",p.html],...(p.files || [])]);
}
function backupError(err) {
  pop(L("备份与恢复","Backup & restore"),"<p>"+esc(err.message)+"</p>");
}
function readyForData() {
  requireLocal(storeReady && !processing,L("请等待插件存储就绪、安装完成后重试","Wait for plugin storage and installations, then retry"));
}
async function exportBackup() {
  const button=$('[data-do="exportData"]');
  const selected=all("[data-backup]:checked").map(b=>b.dataset.backup);
  if (!selected.length) return;
  button.disabled=true;
  try {
    let packageBytes=0;
    const entries=[], {folders,favorites,tabs,selected:active,...prefs}=state;
    const json=(type,data)=>JSON.stringify({format:"LingLong-Calc",version:1,type,data},null,2);
    if (selected.includes("html")) entries.push(["LingLong-Calc.html",portableHTML]);
    if (selected.includes("favorites")) entries.push(["Favorites.llfav",json("favorites",{folders,favorites})]);
    if (selected.includes("preferences")) entries.push(["Preferences.llprefs",json("preferences",prefs)]);
    if (selected.includes("plugins")) {
      readyForData();
      const list=[];
      for (const p of installed.values()) {
        const pkg=pluginArchive(p);
        requireLocal(pkg.size<=localLimit,L("插件超出导入限制：","Plugin exceeds import limit: ")+p.id);
        packageBytes+=pkg.size;
        requireLocal(packageBytes<=backupMax,L("备份超过 512 MiB","Backup exceeds 512 MiB"));
        entries.push(["plugins/"+p.id+".llcalc",await pkg.arrayBuffer()]);
        list.push({id:p.id,disabled:p.disabled,policy:p.policy});
      }
      entries.push(["plugins/list.json",json("plugins",list)]);
    }
    const zip=archive(entries);
    requireLocal(zip.size<=backupMax && entries.length<=4096,L("备份过大，请分项导出","Backup too large. Export fewer items."));
    const link=document.createElement("a");
    link.href=URL.createObjectURL(zip);
    link.download="LingLong-Calc-"+new Date().toISOString().slice(0,10)+".zip";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
  } catch(err) { backupError(err); }
  finally { button.disabled=false; }
}
function importBackup() {
  const picker=document.createElement("input");
  picker.type="file";
  picker.onchange=()=>{ if (picker.files[0]) inspectBackup(picker.files[0]); };
  picker.click();
}
async function inspectBackup(file) {
  const invalid=L("备份不完整或格式不正确","Incomplete or invalid backup");
  const title=L("数据导入","Import data");
  pop(title,L("<p>正在识别备份…</p>","<p>Reading backup…</p>"));
  const marker=dialog.lastElementChild;
  try {
    const zipped=new DataView(await file.slice(0,4).arrayBuffer());
    requireLocal(file.size<=backupMax && zipped.byteLength===4,invalid);
    const files=zipped.getUint32(0,true)===0x04034b50 ? await unpackLocal(file,backupMax) :
      new Map([["data",await file.arrayBuffer()]]);
    const data=new Map(), names=backupNames(), plugins=[];
    for (const [path,bytes] of files) {
      if (path==="LingLong-Calc.html" || /^plugins\/.+\.llcalc$/.test(path)) continue;
      const {format,version,type,data:value}=JSON.parse(new TextDecoder().decode(bytes));
      requireLocal(format==="LingLong-Calc" && version===1 && ["plugins","preferences","favorites"].includes(type) &&
        !data.has(type) && value && typeof value==="object",invalid);
      data.set(type,value);
    }
    const library=data.get("favorites"), preferences=data.get("preferences");
    if (library) requireLocal(Array.isArray(library.folders) && Array.isArray(library.favorites),invalid);
    if (preferences) requireLocal(typeof preferences.theme==="string" && typeof preferences.language==="string" &&
      typeof preferences.feed==="string" && sourceBase(preferences.feed)===preferences.feed,invalid);
    const parsed=restore({library,preferences});
    if (preferences) {
      for (const k of ["language","theme","density","layout","categoryView","grouping","startupMotion","fold","resume","auto"])
        requireLocal(preferences[k]===parsed[k],invalid);
    }
    if (library) requireLocal(parsed.folders.length===library.folders.length &&
      parsed.favorites.length===library.favorites.length,invalid);
    const ids=new Set();
    if (data.has("plugins")) {
      requireLocal(Array.isArray(data.get("plugins")),invalid);
      for (const {id,disabled,policy} of data.get("plugins")) {
        const bytes=files.get("plugins/"+id+".llcalc");
        requireLocal(bytes && !ids.has(id),invalid);
        ids.add(id);
        const p=await readLocal(new File([bytes],id+".llcalc"));
        requireLocal(p.id===id,invalid);
        if (!installed.has(id)) plugins.push({...p,disabled:!!disabled,policy:["pin","off","on"].includes(policy)?policy:"global"});
      }
    }
    requireLocal([...files.keys()].filter(path=>/^plugins\/.+\.llcalc$/.test(path)).length===ids.size,invalid);
    const html=files.has("LingLong-Calc.html");
    requireLocal(data.size || html,invalid);
    if (!dialog.open || !marker.isConnected) return;
    const rows=[...data.keys()].map(k=>names[k]).join(" · ");
    pop(title,"<p>"+esc(rows)+"</p>"+
      (html?L("<p>便携版 HTML 请解压后直接打开。</p>","<p>Extract and open the portable HTML separately.</p>"):"")+
      (preferences?"<p>"+L("市场来源：","Source: ")+esc(preferences.feed||"—")+"</p>":"")+
      (library||preferences?L("<p>将替换备份中对应的收藏夹或偏好设置。</p>","<p>Included favorites or preferences will replace current values.</p>"):"")+
      (ids.size?"<p>"+L("按本地插件恢复，跳过已有 ID。仅导入可信备份。","Restore as local plugins, skipping installed IDs. Only import trusted backups.")+
        "</p><small>"+plugins.map(p=>esc(pluginName(p)+" · "+p.capabilities.join(", "))).join("<br>")+"</small>":"")+
      '<div class="bar">'+(library||preferences||plugins.length?btn("applyBackup",L("确认导入","Restore"),"","primary"):"")+
      btn("close",L("取消","Cancel"),"","soft")+"</div>");
    const apply=$('[data-do="applyBackup"]');
    if (!apply) return;
    dialog.addEventListener("close",()=>{apply.onclick=null;},{once:true});
    apply.onclick=async()=>{
      apply.disabled=true;
      try {
        readyForData();
        const changes=new Map();
        if (library) changes.set(slot+":favorites",JSON.stringify({folders:parsed.folders,favorites:parsed.favorites}));
        if (preferences) {
          const {folders,favorites,tabs,selected,...prefs}=parsed;
          changes.set(slot,JSON.stringify(prefs));
        }
        const prior=new Map([...changes.keys()].map(k=>[k,localStorage.getItem(k)]));
        try {
          for (const [k,v] of changes) localStorage.setItem(k,v);
          if (plugins.length) await packages("readwrite",s=>{
            let req;
            for (const p of plugins) req=s.add(p);
            return req;
          });
        } catch(err) {
          for (const [k,v] of prior) v===null ? localStorage.removeItem(k) : localStorage.setItem(k,v);
          throw err;
        }
        resetting=true;
        notifyPackages();
        location.reload();
      } catch(err) { backupError(err); }
    };
  } catch(err) { if (marker.isConnected && dialog.open) backupError(err); }
}
function confirmReset() {
  const erase=$("#erasePlugins").checked;
  pop(L("确认恢复出厂设置？","Confirm factory reset?"),
    L("<p>将清空收藏夹、偏好设置、标签页、插件存档和目录缓存。此操作无法撤销。</p>",
      "<p>Favorites, preferences, tabs, saved plugin data and catalog caches will be erased. This cannot be undone.</p>")+
    "<p><strong>"+(erase?L("同时卸载所有插件","All plugins will also be removed"):L("保留已安装插件","Installed plugins will be kept"))+
    '</strong></p><div class="bar">'+btn("close",L("取消","Cancel"),"","soft")+
    btn("confirmReset",L("确认重置","Reset now"),"","resetButton")+"</div>");
  const confirm=$('[data-do="confirmReset"]');
  confirm.onclick=async()=>{
    confirm.disabled=true;
    try {
      readyForData();
      if (erase) await packages("readwrite",s=>s.clear());
      resetting=true;
      catalogRequest?.abort();
      for (const t of desk) t.plugin?.dispose();
      for (const k of Object.keys(localStorage)) {
        if (k===slot || k===slot+":session" || k===slot+":favorites" || k.startsWith(slot+":guest:") ||
            k.startsWith(slot+":plugin:") || k.startsWith("ll-directory-1:")) localStorage.removeItem(k);
      }
      localStorage.setItem(pluginSpace,"factory-reset");
      localStorage.removeItem(pluginSpace);
      location.reload();
    } catch(err) { resetting=false; backupError(err); }
  };
}
