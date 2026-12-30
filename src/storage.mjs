// This namespace is independent of all released versions.
const slot = "linglong-calc-ui:" + location.pathname.replace(/\/rebuild\/index\.html$/, "/rebuild/");
function restore() {
  const data = {
    language: "system",
    theme: "system",
    density: "normal",
    startupMotion: true,
    fold: false,
    resume: false,
    auto: false,
    folders: [],
    sections: {},
    grouping: "auto",
    categoryView: "grid",
    layout: "list",
    tabs: [],
    selected: 0,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(slot));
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
      data.tabs = raw.tabs.filter((n) => typeof n === "string" && n.trim() && n.length <= 40);
      if (Number.isInteger(raw.selected)) data.selected = raw.selected;
    }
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
  try {
    localStorage.setItem(slot, JSON.stringify(state));
  } catch {
    if (!warned) toast(L("偏好设置仅在本次打开期间生效", "Preferences are temporary"));
    warned = true;
  }
}
