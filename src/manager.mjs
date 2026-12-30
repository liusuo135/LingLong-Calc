// Each committed record owns a verified entry and its matching metadata.
// Guest state lives separately in runtime.mjs and survives package removal.
const installed = new Map(), jobs = new Map(), chosen = new Set();
const pluginSpace = "ll-packages:" + slot;
const pluginName = p => L(p.name.zh, p.name.en);
const remote = id => marketItems.find(p => p.id === id);
const busy = id => ["waiting", "downloading"].includes(jobs.get(id)?.status);
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
function newer(p, old) {
  if (!p || !old || p.source !== (old.source || officialBase)) return false;
  const a = p.version.split("."), b = old.version.split(".");
  for (let i = 0; i < 3; i++) if (+a[i] !== +b[i]) return +a[i] > +b[i];
  return false;
}
const hasUpdate = id => installed.get(id)?.policy !== "pin" && newer(remote(id), installed.get(id));
let database, storeReady = false, processing = false;
function packages(mode, operation) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction("plugins", mode);
    const result = operation(tx.objectStore("plugins"));
    tx.oncomplete = () => resolve(result.result);
    tx.onabort = () => reject(tx.error);
  });
}
function closeInstances(id) {
  if (desk.some(t => t.packageId === id)) prune(t => t.packageId !== id);
}
async function restorePackages() {
  try {
    const rows = await packages("readonly", s => s.getAll());
    const next = new Map(rows.map(p => [p.id,p]));
    for (const [id,p] of installed) {
      const item = next.get(id);
      if (!item || item.disabled || item.version !== p.version || item.source !== p.source || item.sha256 !== p.sha256) closeInstances(id);
    }
    installed.clear();
    for (const p of rows) installed.set(p.id,p);
    storeReady = true;
  } catch {
    storeReady = false;
  }
  sidebar();
  refreshProducts();
}
function startManager() {
  let pending = state.tabs.some(t => t.packageId);
  if (!pending) bootDesk();
  const finish = () => {
    if (!pending) return;
    pending = false;
    bootDesk();
  };
  try {
    const req = indexedDB.open(pluginSpace,1);
    req.onerror = req.onblocked = finish;
    req.onupgradeneeded = () => req.result.createObjectStore("plugins",{keyPath:"id"});
    req.onsuccess = () => {
      database = req.result;
      database.onversionchange = () => { database.close(); storeReady = false; };
      restorePackages().finally(finish).then(autoCheck);
    };
  } catch { finish(); }
}
window.addEventListener("storage", e => {
  if (e.key !== pluginSpace || resetting) return;
  if (e.newValue==="factory-reset") {
    resetting=true;
    for (const t of desk) t.plugin?.dispose();
    location.reload();
  } else if (database) restorePackages();
});
function notifyPackages() {
  try { localStorage.setItem(pluginSpace, String(Date.now())); } catch {}
}
function installedTab(id, name) {
  const p = installed.get(id);
  if (!p || p.disabled) return;
  const running = desk.find(t => t.packageId === id);
  return running || openPlugin({...p, name:name || pluginName(p),
    capabilities:p.permissionDemo ? [] : p.capabilities});
}
function launchInstalled(id) {
  activate(installedTab(id));
}
function finishSelection() {
  chosen.clear();
  if (selecting && route === "market") {
    selecting = false;
    market();
  }
}
function enqueue(ids, automatic = false) {
  if (!storeReady) return toast(L("本地存储不可用，请检查浏览器设置","Local storage unavailable"));
  if (!automatic) dialog.close();
  for (const id of ids) {
    const item = remote(id);
    if (!item || busy(id) || (installed.has(id) && !hasUpdate(id))) continue;
    jobs.set(id,{item,automatic,status:"waiting"});
  }
  if (!automatic) finishSelection();
  processQueue();
}
async function verifiedFile(path, expected, signal) {
  const response = await marketFile(path,signal);
  const bytes = await response.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256",bytes);
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("");
  if (hex !== expected) throw Error("integrity");
  return bytes;
}
async function processQueue() {
  if (processing) return refreshProducts();
  processing = true;
  try {
    for (;;) {
      const job = [...jobs.values()].find(j => j.status === "waiting");
      if (!job) break;
      const p = job.item;
      job.status = "downloading";
      job.controller = new AbortController();
      const timer = setTimeout(() => job.controller.abort(),30000);
      refreshProducts();
      try {
        if (p.source !== state.feed) throw Error("Source changed");
        const bytes = await verifiedFile(p.entry,p.sha256,job.controller.signal);
        const files = new Map();
        for (const [path,hash] of Object.entries(p.resources)) {
          files.set(path,await verifiedFile("plugins/"+p.id+"/"+path,hash,job.controller.signal));
        }
        const html = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
        if (!html.trim()) throw Error("integrity");
        if (job.controller.signal.aborted) throw Error("aborted");
        clearTimeout(timer);
        job.controller = null;
        // Compare and replace in one transaction, including concurrent browser tabs.
        let saved;
        await packages("readwrite", s => {
          const req = s.get(p.id);
          req.onsuccess = () => {
            const old = req.result;
            if (old?.policy === "pin" || (old && !newer(p,old))) return;
            if (job.automatic && (!old || !allowsAuto(old) || addsPermissions(p,old))) return;
            const categoryPath = directory?.allNodes.get(p.category)?.line.map(({id,name,en,d,ink}) => ({id,name,en,d,ink}));
            saved = {...p,html,files,categoryPath,policy:old?.policy || "global",disabled:old?.disabled || false};
            s.put(saved);
          };
          return req;
        });
        if (saved) {
          closeInstances(p.id);
          installed.set(p.id,saved);
          notifyPackages();
        } else await restorePackages();
        job.status = saved ? "done" : "cancelled";
        sidebar();
        if (saved) toast(pluginName(p)+L(" 已安装"," installed"));
      } catch (err) {
        job.status = job.cancelled ? "cancelled" :
          err?.message === "integrity" ? "integrity" : job.controller ? "failed" : "storage";
        if (!job.cancelled) toast(pluginName(p)+" · "+jobLabel(job));
      } finally {
        clearTimeout(timer);
        job.controller = null;
        refreshProducts();
        if (dialog.open && $("#policy")?.dataset.id === p.id) packageDetail(p.id);
      }
    }
  } finally { processing = false; }
}
let removal = [];
async function manage(action, ids) {
  ids = ids.filter(id => installed.has(id) && !busy(id));
  if (!ids.length) return;
  if (action === "remove") {
    removal = ids;
    return pop(L("卸载插件？","Uninstall plugins?"),
      "<p>"+ids.map(id => esc(pluginName(installed.get(id)))).join(" · ")+"</p><p>"+
      L("将关闭相关标签、卸载插件并取消收藏，保留收藏夹和插件数据。","Closes related tabs and removes plugins from installations and favorites. Folders and saved data are kept.")+
      "</p>"+btn("confirmRemove",L("确认卸载","Uninstall"),"","primary"));
  }
  dialog.close();
  try {
    await packages("readwrite", s => {
      let req;
      for (const id of ids) {
        if (action === "uninstall") req = s.delete(id);
        else {
          const read = s.get(id);
          read.onsuccess = () => {
            if (read.result) s.put({...read.result,disabled:action === "disable"});
          };
          req = read;
        }
      }
      return req;
    });
    if (action === "uninstall") {
      const removed = new Set(ids);
      state.favorites = state.favorites.filter(f => !removed.has(f.id));
      save();
    }
    finishSelection();
    for (const id of ids) jobs.delete(id);
    await restorePackages();
    notifyPackages();
  } catch { toast(L("无法修改本地插件","Could not modify installed plugins")); }
}

function allowsAuto(p) {
  return (p.policy === "on" || ((p.policy || "global") === "global" && state.auto)) &&
    !desk.some(t => t.packageId === p.id);
}
function addsPermissions(next,old) {
  return !next.permissionDemo && next.capabilities.some(k=>old.permissionDemo || !old.capabilities.includes(k));
}
function autoUpdate() {
  const ids = [...installed.values()].filter(p => allowsAuto(p) && hasUpdate(p.id) &&
    !addsPermissions(remote(p.id),p) && !busy(p.id)).map(p => p.id);
  if (ids.length) enqueue(ids,true);
}
function autoCheck() {
  if (![...installed.values()].some(allowsAuto)) return;
  if (lastSync) autoUpdate();
  else if (!loading) loadDirectory();
}
async function setPolicy(field) {
  const id = field.dataset.id, policy = field.value;
  if (busy(id) || !installed.has(id)) return;
  field.disabled = true;
  try {
    await packages("readwrite", store => {
      const req = store.get(id);
      req.onsuccess = () => { if (req.result) store.put({...req.result,policy}); };
      return req;
    });
    await restorePackages();
    notifyPackages();
    autoCheck();
  } catch { toast(L("更新设置保存失败","Could not save update policy")); }
  if (dialog.open && field.isConnected) packageDetail(id);
}
