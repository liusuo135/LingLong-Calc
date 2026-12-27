const slot =
  "linglong-calc-1" + (location.protocol === "file:" ? location.pathname : "");
const portable = JSON.parse(document.querySelector("#portable").textContent);
const appSource = document.querySelector("script[type=module]").textContent;
let db,
  temporary = false;
const state = {
  installed: {},
  previous: {},
  sources: {},
  prefs: {},
  recent: [],
  stars: [],
  history: [],
  layout: "grid",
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
    state.stars = portable.stars;
    state.theme = portable.theme;
    state.layout = portable.layout;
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
    if (old) Object.assign(state, old);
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
    toast("无法写入本地，请到设置备份插件");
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
    stars: state.stars,
    theme: state.theme,
    layout: state.layout,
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
  must(Array.isArray(items) && items.length <= 500, "目录最多 500 项");
  const ids = new Set();
  for (const p of items) {
    must(bytes(p) <= 65536 && !ids.has(p.id), "插件过大或 ID 重复");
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
function catalog() {
  const map = new Map(bundled.map((p) => [p.id, p]));
  for (const p of state.cache)
    if (!map.has(p.id) || compare(p.version, map.get(p.id).version) > 0)
      map.set(p.id, p);
  return Array.from(map.values());
}
function originOf(p) {
  return bundled.includes(p) ? "builtin" : state.feed;
}
function newer(p) {
  const old = installed(p.id);
  return (
    old &&
    state.sources[p.id] === originOf(p) &&
    compare(p.version, old.version) > 0
  );
}
function updates() {
  return catalog().filter(newer);
}
function applyUpdates(items) {
  const list = items.filter((p) => newer(p) && !pref(p.id).locked);
  for (const p of list) install(p, originOf(p));
  save();
  return list.length;
}
let checking = false;
async function refresh(silent = false) {
  if (checking) return;
  if (!state.feed) {
    if (!silent) settings("请先设置可信市场地址。当前使用内置样板。");
    return;
  }
  checking = true;
  const url = state.feed;
  try {
    const res = await fetch(url, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    must(res.ok && res.body, "无法访问市场");
    const reader = res.body.getReader(),
      decoder = new TextDecoder();
    let raw = "",
      n = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > 4000000) {
        await reader.cancel();
        throw Error("目录过大");
      }
      raw += decoder.decode(value, { stream: true });
    }
    const list = packages(JSON.parse(raw + decoder.decode()));
    must(url === state.feed, "市场地址已更改");
    state.cache = list;
    state.checked = Date.now();
    const count = applyUpdates(
      updates().filter((p) => pref(p.id).auto ?? state.auto),
    );
    if (!silent || count)
      toast(
        count
          ? "自动更新 " + count + " 项"
          : "可更新 " + updates().length + " 项",
      );
    sidebar();
    if (route === "market") market();
  } catch {
    if (!silent) toast("市场连接或校验失败，保留原目录和插件");
  } finally {
    checking = false;
  }
}
let directory;
async function folder() {
  if (!window.showDirectoryPicker) {
    pop(
      "插件文件夹",
      "<p>此浏览器不支持文件夹写入。请用导出备份，或在插件详情中导出独立的 .llcalc 文件。</p>",
    );
    return;
  }
  try {
    directory = await showDirectoryPicker({ mode: "readwrite" });
    folderPanel();
  } catch (e) {
    if (e.name !== "AbortError")
      pop("文件夹不可用", "<p>请使用导出备份或导入文件。</p>");
  }
}
function folderPanel(msg = "") {
  pop(
    "插件文件夹",
    "<p>" +
      esc(directory.name) +
      " · 本次打开期间有效</p><p>导出会在此目录新建一个带时间的子文件夹，保存所有已安装插件。恢复时请选中该子文件夹，再点读取。不会删除磁盘文件，也不会自动同步。</p><p>" +
      esc(msg) +
      '</p><div class="bar">' +
      btn("folderOut", "导出全部插件", "", "primary") +
      btn("folderIn", "读取插件", "", "soft") +
      btn("folder", "更换文件夹", "", "soft") +
      "</div>",
  );
}
async function folderAction(write) {
  try {
    if (write) {
      const list = Object.values(state.installed);
      must(list.length, "尚未安装插件");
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
      folderPanel("已导出 " + list.length + " 个插件至 " + sub.name);
    } else {
      const files = [];
      for await (const item of directory.values())
        if (item.kind === "file" && item.name.endsWith(".llcalc"))
          files.push(await item.getFile());
      must(files.length, "当前目录未找到 .llcalc 文件");
      await importFiles(files);
    }
  } catch (e) {
    folderPanel(e.message);
  }
}
