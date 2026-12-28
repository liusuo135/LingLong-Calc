const slot =
  "linglong-calc-1" + (location.protocol === "file:" ? location.pathname : "");
const portable = JSON.parse(document.querySelector("#portable").textContent);
const appSource = document.querySelector("script[type=module]").textContent;
let db,
  temporary = false;
const state = {
  folders: [], sections: {}, grouping: "auto", startFolder: "", resume: false, session: null,
  installed: {},
  previous: {},
  sources: {},
  prefs: {},
  recent: [],
  stars: [],
  history: [],
  layout: "list", density: "normal",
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
    folders: state.folders,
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
    old && p.api === 1 &&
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
  must(res.ok && res.body, "无法访问市场");
  const reader = res.body.getReader();
  const chunks = [];
  let n = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await reader.cancel();
      throw Error("文件过大");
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
  must(data.length === entry.size, "大小不符");
  must(globalThis.crypto?.subtle, "请在 HTTPS 或本机环境安装");
  const hash = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, "0")).join("");
  must(hex === entry.sha256, "文件校验失败");
  const p = validate(decodeJSON(data));
  const actual = indexEntry(p, data.length, hex);
  must(Object.keys(actual).every(k => JSON.stringify(actual[k]) ===
    JSON.stringify(entry[k])), "目录和插件不一致");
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
      const eligible = () => item.api === 1 && installed(item.id) === before &&
        source && source === state.feed && state.cache.includes(item) &&
        (update ? newer(item) && !pref(item.id).locked &&
          (!automatic || (pref(item.id).auto ?? state.auto)) : !before);
      if (!eligible()) continue;
      try {
        if (item.sha256 && !automatic) toast("正在下载 " + item.name);
        const pkg = await resolvePackage(item, source);
        if (!eligible()) continue;
        install(pkg, source);
        count++;
      } catch (err) {
        failed.push(item.name + " · " + err.message);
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
  if (!result) return toast("正在处理其他插件，请稍候");
  const msg = (update ? "已更新 " : "已安装 ") + result.count + " 项";
  if (result.failed.length) {
    sidebar();
    if (route === "market") listing();
    pop("部分插件未完成", "<p>" + msg + "</p><p>" +
      result.failed.map(esc).join("<br>") + "</p><p>请检查网络或重新同步目录后重试。</p>");
  } else finish(msg);
}
let checking = false;
const officialFeed = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/main/dist/index.json";
function siteFeed() {
  if (location.protocol === "https:" ||
      (location.protocol === "http:" && ["localhost", "127.0.0.1"].includes(location.hostname)))
    return new URL("./index.json", location.href).href;
  return "";
}
async function refresh(silent = false) {
  if (checking || transferring) return;
  if (!state.feed) {
    if (!silent) settings("请输入可信市场地址，或通过本地安装导入 .llcalc 文件。");
    return;
  }
  checking = true;
  const url = state.feed;
  if (!silent) toast("正在同步目录…");
  try {
    const data = decodeJSON(await fetchBytes(url, 4000000));
    const list = Array.isArray(data) ? packages(data) : validateIndex(data);
    must(url === state.feed, "市场地址已更改");
    state.cache = list;
    state.checked = Date.now();
    await save();
    const result = await transfer(updates(), true, true);
    if (result?.failed.length) toast("部分更新失败，请前往「更新」页面重试");
    else if (!silent || result?.count)
      toast(result?.count ? "自动更新 " + result.count + " 项" :
        "目录已同步 · 可更新 " + updates().length + " 项");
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
