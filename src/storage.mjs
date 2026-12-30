// This namespace is independent of all released versions.
const slot = "linglong-calc-ui:" + location.pathname.replace(/\/rebuild\/index\.html$/, "/rebuild/");
const officialBase = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/rebuild/market/";
function sourceBase(value) {
  const input = value.trim();
  if (!input) return "";
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || /[?#]/.test(url.href)) return null;
    if (url.pathname.endsWith("/index.json")) return new URL(".",url).href;
    if (/\.json$/i.test(url.pathname)) return null;
    return url.href.endsWith("/") ? url.href : url.href + "/";
  } catch { return null; }
}
function restore(snapshot) {
  const data = {
    language: "system",
    theme: "system",
    density: "normal",
    startupMotion: true,
    fold: false,
    resume: false,
    auto: false,
    feed: officialBase,
    folders: [],
    favorites: [],
    sections: {},
    grouping: "auto",
    installedOrder: {},
    categoryView: "grid",
    layout: "list",
    tabs: [],
    selected: 0,
  };
  try {
    const raw = snapshot ? {...snapshot.preferences} : JSON.parse(localStorage.getItem(slot)) || {};
    const read = key => {
      try { return JSON.parse(localStorage.getItem(slot + ":" + key)); }
      catch { return null; }
    };
    const library = snapshot ? snapshot.library : read("favorites");
    const session = snapshot ? null : read("session");
    if (library) raw.folders = library.folders;
    if (session) {
      raw.tabs = session.tabs;
      raw.selected = session.selected;
    }
    if (!raw || typeof raw !== "object") return data;
    for (const key of ["fold", "startupMotion", "resume", "auto"])
      if (typeof raw[key] === "boolean") data[key] = raw[key];
    for (const [key, allowed] of Object.entries({
      theme: ["light", "dark", "system"],
      density: ["normal", "compact"],
      language: ["zh", "en", "system"],
      layout: ["list", "grid"],
      categoryView: ["grid", "list"],
      grouping: ["auto", "0", "1", "2", "3"],
    }))
      if (allowed.includes(raw[key])) data[key] = raw[key];
    if (data.resume && Array.isArray(raw.tabs)) {
      for (const tab of raw.tabs) {
        const name = typeof tab === "string" ? tab : tab?.name;
        if (typeof name !== "string" || !name.trim()) continue;
        if (tab?.packageId && typeof tab.packageId !== "string") continue;
        data.tabs.push({name, packageId:tab?.packageId || ""});
      }
      if (Number.isInteger(raw.selected)) data.selected = raw.selected;
    }
    for (const [key, ids] of Object.entries(raw.installedOrder || {}))
      if (/^(installed|cat:[a-z0-9_.-]+)$/.test(key) && Array.isArray(ids))
        data.installedOrder[key] = ids.filter(id => typeof id === "string");
    if (typeof raw.feed === "string") data.feed = sourceBase(raw.feed) ?? officialBase;
    const seen = new Set([""]);
    if (Array.isArray(raw.folders))
      for (const f of raw.folders) {
        if (
          !f ||
          typeof f.key !== "string" ||
          !/^[a-f0-9-]{1,50}$/.test(f.key) ||
          seen.has(f.key) ||
          !seen.has(f.parent) ||
          typeof f.name !== "string" ||
          !f.name.trim() ||
          f.name.length > 40
        )
          continue;
        data.folders.push({ key: f.key, parent: f.parent, name: f.name });
        seen.add(f.key);
        if (data.folders.length === 500) break;
      }
    if (Array.isArray(library?.favorites))
      data.favorites = library.favorites.filter(f => f && seen.has(f.folder) &&
        typeof f.id === "string" && /^[a-z0-9][a-z0-9._-]*$/.test(f.id));
    for (const k of ["favorites", "installed", ...data.folders.map((f) => "group:" + f.key)])
      if (typeof raw.sections?.[k] === "boolean") data.sections[k] = raw.sections[k];
    for (const [key, open] of Object.entries(raw.sections || {}))
      if (/^cat:[a-z0-9_.-]+$/.test(key) && typeof open === "boolean") data.sections[key] = open;
  } catch {
    /* Invalid or unavailable storage leaves the shell usable in memory. */
  }
  return data;
}
const state = restore();
let warned = false;
function save() {
  if (resetting) return;
  try {
    const { folders, favorites, tabs, selected, ...preferences } = state;
    const put = (key, data) => localStorage.setItem(slot + ":" + key, JSON.stringify(data));
    put("favorites", {folders, favorites});
    if (state.resume) put("session", {tabs, selected});
    else localStorage.removeItem(slot + ":session");
    localStorage.setItem(slot, JSON.stringify(preferences));
  } catch {
    if (!warned) toast(L("偏好设置仅在本次打开期间生效", "Preferences are temporary"));
    warned = true;
  }
}
