const slot =
  "linglong-calc-1" + (location.protocol === "file:" ? location.pathname : "");
const portable = JSON.parse(document.querySelector("#portable").textContent);
const appSource = document.querySelector("script[type=module]").textContent;
let db,
  temporary = false;
const state = {
  language:"system",
  folders: [], sections: {}, grouping: "auto", startFolder: "", resume: false, session: null,
  installed: {},
  previous: {},
  sources: {},
  prefs: {},
  recent: [],
  stars: [],
  history: [],
  layout: "list", categoryView: "grid", density: "normal",
  theme: "system",
  fold: false,
  feed: "",
  cache: [],
  checked: 0,
  auto: false,
  daily: true,
};
function transaction(write) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("prefs", write ? "readwrite" : "readonly"),
      obj = tx.objectStore("prefs");
    const req = write ? obj.put(state, slot) : obj.get(slot);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
async function restore() {
  if (portable) {
    for (const p of packages(portable.items)) install(p, "local");
    state.folders = folderData(portable.folders || []);
    state.stars = portable.stars;
    state.theme = portable.theme;
    state.layout = portable.layout;
    state.language=portable.language||"system";
    state.prefs = portable.prefs;
    return;
  }
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(slot, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("prefs");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const old = await transaction(false);
    if (old) {
      Object.assign(state, old);
      const previousFeed="https://liusuo135.github.io/LingLong-Calc/dist/index.json";
      if(state.feed===previousFeed){state.feed=officialFeed;state.checked=0;}
      for(const [id,url] of Object.entries(state.sources)) if(url===previousFeed)state.sources[id]=officialFeed;
      for(const row of Object.values(state.previous)) if(row.source===previousFeed)row.source=officialFeed;
      if(state.registry){
        try {useRegistry(verifyRegistry(state.registry));} catch {delete state.registry;}
      }
    }
    await transaction(true);
  } catch {
    temporary = true;
  }
}
async function save() {
  if (!db || temporary) return;
  try {
    await transaction(true);
  } catch {
    temporary = true;
    toast(L("无法写入本地，请到设置备份插件","Cannot save. Back up your plugins in Settings."));
    sidebar();
  }
}
function download(name, data) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function snapshot() {
  const items = Object.values(state.installed);
  return {
    format: 1,
    items,
    folders: state.folders,
    stars: state.stars,
    theme: state.theme,
    layout: state.layout,
    language:state.language,
    prefs: state.prefs,
  };
}
function backup() {
  download("LingLong-backup.json", snapshot());
}
function portableExport() {
  const json = JSON.stringify(snapshot()).replaceAll("<", "\\u003c");
  const html = shell
    .replace("/*APP*/", () => appSource)
    .replace('id="portable">null', () => 'id="portable">' + json);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  a.download = "LingLong-Calc-Portable.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function packages(items) {
  must(Array.isArray(items) && items.length <= 500, L("目录最多 500 项","Maximum 500 items"));
  const ids = new Set();
  for (const p of items) {
    must(bytes(p) <= 65536 && !ids.has(p.id), L("插件过大或 ID 重复","Oversize plugin or duplicate ID conflict"));
    validate(p);
    ids.add(p.id);
  }
  return items;
}
function bytes(p) {
  return new TextEncoder().encode(JSON.stringify(p)).length;
}
function pref(id) {
  return own(state.prefs, id) ? state.prefs[id] : {};
}
function setting(id, obj) {
  state.prefs[id] = { ...pref(id), ...obj };
}
function install(p, source) {
  const old = installed(p.id);
  if (old) state.previous[p.id] = { pkg: old, source: state.sources[p.id] };
  state.installed[p.id] = p;
  state.sources[p.id] = source;
}
let cachedItems, catalogMap;
function marketMap() {
  if (cachedItems === state.cache) return catalogMap;
  const map = new Map(state.cache.map(p => [p.id, p]));
  cachedItems = state.cache;
  catalogMap = map;
  return map;
}
function catalog() {
  return Array.from(marketMap().values());
}
function newer(p) {
  const old = installed(p.id);
  return (
    old && compatible(p) &&
    state.sources[p.id] === state.feed &&
    compare(p.version, old.version) > 0
  );
}
function updates() {
  return catalog().filter(newer);
}
async function fetchBytes(url, limit) {
  const res = await fetch(url, {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  must(res.ok && res.body, L("无法访问市场","Request failed"));
  const reader = res.body.getReader();
  const chunks = [];
  let n = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await reader.cancel();
      throw Error(L("文件过大","File too large"));
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
const decodeJSON = data => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
async function resolvePackage(entry, source) {
  if (!entry.sha256) return validate(entry); // Legacy directory with complete packages.
  const url = new URL("./packages/" + entry.id + ".llcalc", source);
  const data = await fetchBytes(url, entry.size);
  must(data.length === entry.size, L("大小不符","Size mismatch"));
  must(globalThis.crypto?.subtle, L("请在 HTTPS 或本机环境安装","Install over HTTPS or localhost"));
  const hash = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, "0")).join("");
  must(hex === entry.sha256, L("文件校验失败","File verification failed"));
  const p = validate(decodeJSON(data));
  const actual = indexEntry(p, data.length, hex);
  must(Object.keys(actual).every(k => JSON.stringify(actual[k]) ===
    JSON.stringify(entry[k])), L("目录和插件不一致","Catalog mismatch"));
  return p;
}
let transferring = false;
async function transfer(items, update, automatic = false) {
  if (transferring) return;
  transferring = true;
  const failed = [];
  let count = 0;
  try {
    for (const item of items) {
      const before = installed(item.id), source = state.feed;
      const eligible = () => compatible(item) && installed(item.id) === before &&
        source && source === state.feed && state.cache.includes(item) &&
        (update ? newer(item) && !pref(item.id).locked &&
          (!automatic || (pref(item.id).auto ?? state.auto)) : !before);
      if (!eligible()) continue;
      try {
        if (item.sha256 && !automatic) toast(L("正在下载 ","Downloading ") + local(item).name);
        const pkg = await resolvePackage(item, source);
        if (!eligible()) continue;
        install(pkg, source);
        count++;
      } catch (err) {
        failed.push(local(item).name + " · " + localError(err.message));
      }
    }
    if (count) await save();
    return { count, failed };
  } finally {
    transferring = false;
  }
}
async function applySelection(items, update = false) {
  const result = await transfer(items.filter(Boolean), update);
  if (!result) return toast(L("正在处理其他插件，请稍候","Another transfer is in progress"));
  const msg = (update ? L("已更新 ","Updated ") : L("已安装 ","Installed ")) + result.count + L(" 项"," items");
  if (result.failed.length) {
    sidebar();
    if (route === "market") listing();
    pop(L("部分插件未完成","Transfer incomplete"), "<p>" + msg + "</p><p>" +
      result.failed.map(esc).join("<br>") + L("</p><p>请检查网络或重新同步目录后重试。</p>","</p><p>Check your connection or sync the catalog again.</p>"));
  } else finish(msg);
}
let checking = false;
const project="https://github.com/"+repository;
const onlineHome="https://"+repository.split("/")[0].toLowerCase()+".github.io/"+repository.split("/")[1]+"/";
const officialFeed = "https://raw.githubusercontent.com/"+repository+"/main/dist/index.json";
function useRegistry(reg){
  taxonomy=reg.groups;
  categoryIcons=reg.icons;
  state.registry=reg;
}
async function refresh(silent = false, catalogOnly=false) {
  if (checking || transferring) return;
  if (!state.feed) {
    if (!silent) settings(L("请输入可信市场地址，或通过本地安装导入 .llcalc 文件。","Enter a trusted catalog URL or import a .llcalc file."));
    return;
  }
  checking = true;
  const url = state.feed;
  if (!silent) toast(L("正在同步目录…","Syncing catalog…"));
  try {
    const data = decodeJSON(await fetchBytes(url, 4000000));
    const list = Array.isArray(data) ? packages(data) : validateIndex(data);
    must(url === state.feed, L("市场地址已更改","Source changed"));
    if(transferring)return;
    const registry=url===officialFeed&&data.registry?verifyRegistry(data.registry):null;
    const groups=registry?.groups||taxonomy;
    must(list.every(p=>p.api!==3||p.paths.every(path=>validPath(path,groups))),"Unknown category");
    const dates={};
    for(const p of list){
      const d=data.releases?.[p.id];
      if(!d)continue;
      must([d.first,d.updated].every(x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x))&&Number.isSafeInteger(d.order));
      dates[p.id]={first:d.first,updated:d.updated,order:d.order};
    }
    const changed=JSON.stringify([state.cache,state.registry,state.dates])!==JSON.stringify([list,registry||state.registry,dates]);
    if(registry)useRegistry(registry);
    state.dates=dates;
    if(changed)state.cache = list;
    if(!catalogOnly)state.checked = Date.now();
    state.synced=Date.now();
    await save();
    if(catalogOnly){
      if(changed&&route==="market"){
        const pos=page.scrollTop;
        listing();
        const label=$('.shopTabs [data-id=updates]');
        if(label)label.textContent=L("更新","Updates")+(updates().length?" "+updates().length:"");
        page.scrollTop=pos;
      }
      return;
    }
    if(url!==state.feed)return;
    const result = await transfer(updates(), true, true);
    if (result?.failed.length) toast(L("部分更新失败，请前往「更新」页面重试","Some updates failed. Retry in Updates."));
    else if (!silent || result?.count)
      toast(result?.count ? L("自动更新 ","Auto-update ") + result.count + L(" 项"," items") :
        L("目录已同步 · 可更新 ","Catalog synced · Updates ") + updates().length + L(" 项"," items"));
    sidebar();
    if (route === "market") market();
  } catch {
    if (!silent) toast(L("市场连接或校验失败，保留原目录和插件","Sync failed. Previous catalog and plugins kept."));
  } finally {
    checking = false;
  }
}
let directory;
async function folder() {
  if (!window.showDirectoryPicker) {
    pop(
      L("插件文件夹","Plugin folder"),
      L("<p>此浏览器不支持文件夹写入。请用导出备份，或在插件详情中导出独立的 .llcalc 文件。</p>","<p>Folder access unavailable. Export a backup or an individual .llcalc file.</p>"),
    );
    return;
  }
  try {
    directory = await showDirectoryPicker({ mode: "readwrite" });
    folderPanel();
  } catch (e) {
    if (e.name !== "AbortError")
      pop(L("文件夹不可用","Folder unavailable"), L("<p>请使用导出备份或导入文件。</p>","<p>Use backup or file import.</p>"));
  }
}
function folderPanel(msg = "") {
  pop(
    L("插件文件夹","Plugin folder"),
    "<p>" +
      esc(directory.name) +
      L(" · 本次打开期间有效</p><p>导出会在此目录新建一个带时间的子文件夹，保存所有已安装插件。恢复时请选中该子文件夹，再点读取。不会删除磁盘文件，也不会自动同步。</p><p>"," · This session only</p><p>Exports create a dated subfolder. Select that subfolder to restore. No files are deleted or synced automatically.</p><p>") +
      esc(msg) +
      '</p><div class="bar">' +
      btn("folderOut", L("导出全部插件","Export all plugins"), "", "primary") +
      btn("folderIn", L("读取插件","Read plugins"), "", "soft") +
      btn("folder", L("更换文件夹","Change folder"), "", "soft") +
      "</div>",
  );
}
async function folderAction(write) {
  try {
    if (write) {
      const list = Object.values(state.installed);
      must(list.length, L("尚未安装插件","No installed plugins"));
      const sub = await directory.getDirectoryHandle(
        "LingLong-" + Date.now() + "-" + crypto.randomUUID().slice(0, 6),
        { create: true },
      );
      for (const p of list) {
        const file = await sub.getFileHandle(p.id + ".llcalc", {
          create: true,
        });
        const writer = await file.createWritable();
        await writer.write(JSON.stringify(p));
        await writer.close();
      }
      folderPanel(L("已导出 ","Exported ") + list.length + L(" 个插件至 "," plugins to ") + sub.name);
    } else {
      const files = [];
      for await (const item of directory.values())
        if (item.kind === "file" && item.name.endsWith(".llcalc"))
          files.push(await item.getFile());
      must(files.length, L("当前目录未找到 .llcalc 文件","No .llcalc files here"));
      await importFiles(files);
    }
  } catch (e) {
    folderPanel(e.message);
  }
}
