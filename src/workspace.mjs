// Tabs keep their own input fields and plugin revision until closed.
const desk = [{ key: "0", name: "基础计算器" }];
let serial = 0, current = desk[0], saveTimer;
const usable = id => installed(id) && !pref(id).disabled;
const openTabs = id => desk.filter(t => t.pkg?.id === id);
const tabName = t => t.name || t.pkg.name;
function remember() {
  if (route === "plugin" && current.pkg) {
    current.values = Object.fromEntries(all("[data-field]").map(e => [e.dataset.field, e.value]));
    current.scroll = page.scrollTop;
    current.expanded = all(".results details").map(d => d.open);
  }
  if (!state.resume) return;
  state.session = {
    selected: Math.max(0, desk.indexOf(current)),
    tabs: desk.slice(1).map(t => ({
      id: t.pkg.id, version: t.pkg.version, name: t.name, values: t.values,
    })),
  };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 220);
}
function createTab(id, fresh = false) {
  if (!usable(id)) return;
  const old = openTabs(id);
  if (!fresh && old.length) return old.includes(current) ? current : old[0];
  const pkg = installed(id);
  const t = { key: String(++serial), pkg, name: "", values: {} };
  if (old.length) {
    let n = 2;
    do t.name = pkg.name + " " + n++;
    while (old.some(x => tabName(x) === t.name));
  }
  desk.push(t);
  return t;
}
function activate(t) {
  if (!t) return;
  remember();
  dialog.close();
  drawer(false);
  current = t;
  active = t.pkg || null;
  route = active ? "plugin" : "home";
  page.className = route;
  if (active) {
    state.recent = [active.id, ...state.recent.filter(id => id !== active.id)].slice(0, 20);
    plugin();
    for (const field of all("[data-field]")) field.value = t.values[field.dataset.field] ?? "";
    recompute();
    all(".results details").forEach((d,i) => d.open = !!t.expanded?.[i]);
  } else home();
  page.scrollTop = t.scroll || 0;
  sidebar();
  remember();
  save();
}
function go(next, p) {
  if (next === "home") return activate(desk[0]);
  if (next === "plugin") return activate(createTab(p.id));
  remember();
  dialog.close();
  drawer(false);
  route = "market";
  active = null;
  page.className = route;
  page.scrollTop = 0;
  sidebar();
  market();
}
function bootDesk() {
  const session = state.resume && state.session;
  if (session) {
    for (const row of session.tabs) {
      const t = createTab(row.id, true);
      if (!t) continue;
      t.name = row.name;
      if (row.version === t.pkg.version) t.values = row.values;
    }
    activate(desk[session.selected] || desk[0]);
  } else {
    const start = state.folders.find(f => f.key === state.startFolder);
    if (start) openGroup(start, false);
    else activate(desk[0]);
  }
}
function prune(keep) {
  const index = desk.indexOf(current);
  for (let i = desk.length - 1; i > 0; i--) if (!keep(desk[i],i)) desk.splice(i,1);
  if (!desk.includes(current)) {
    if (route !== "market") return activate(desk[Math.min(index, desk.length-1)]);
    current = desk[0];
  }
  dialog.close();
  renderTabs();
  remember();
}
function renderTabs() {
  const rail = $("#rail");
  if (!rail) return;
  rail.innerHTML = desk.map(t =>
    '<div class="sheet' + (current === t && route !== "market" ? " selected" : "") +
    '" data-key="' + t.key + '" draggable="' + !!t.pkg + '">' +
    btn("switch", tabName(t), t.pkg?.icon || "calc", "tabname", t.key) +
    (t.pkg ? iconBtn("dismiss","close","关闭 " + tabName(t),t.key) : "") + "</div>"
  ).join("");
  $("#count").textContent = desk.length;
  $("#rail .selected")?.scrollIntoView({inline:"nearest",block:"nearest"});
}
function head(title, actions = "") {
  $("header").innerHTML = iconBtn("toggle","panel","切换侧栏") +
    '<nav id="rail" aria-label="已打开的计算器"></nav><b class="phoneTitle">' +
    esc(route === "plugin" ? tabName(current) : title) + '</b>' +
    iconBtn("search","plus","打开计算器","","desktopAdd") +
    '<button id="count" data-do="tabs" aria-label="标签页"></button>' + actions;
  renderTabs();
}
function tabList() {
  pop("已打开的计算器", desk.map(t =>
    '<div class="row">' + btn("switch", tabName(t), t.pkg?.icon || "calc",
      "nav grow" + (t === current && route !== "market" ? " on" : ""),t.key) +
    (t.pkg ? iconBtn("options","dots","标签操作",t.key) +
      iconBtn("dismiss","close","关闭 " + tabName(t),t.key) : "") + "</div>"
  ).join("") + btn("search","打开计算器","plus","nav"));
}
function tabOptions(t) {
  pop("标签页", (t.pkg ?
    '<input id="newTitle" maxlength="40" aria-label="标签名" value="' +
    esc(tabName(t)) + '">' + btn("rename","重命名","","nav",t.key) +
    btn("duplicate","新建独立副本","plus","nav",t.key) : "") +
    btn("others","关闭其他标签页","","nav",t.key) +
    btn("right","关闭右侧标签页","","nav",t.key));
}
function drawer(open) {
  $("#shell").classList.toggle("open", open);
  $("main").inert = open && mobile.matches;
  if (open) $("aside .search")?.focus();
}
mobile.addEventListener("change", () => drawer(false));
let dragging, touch;
document.addEventListener("dragstart", e => {
  dragging = e.target.closest(".sheet")?.dataset.key;
  if (dragging) e.dataTransfer.setData("text/plain",dragging);
});
document.addEventListener("dragend", () => dragging = null);
document.addEventListener("drop", e => {
  const dest = e.target.closest(".sheet")?.dataset.key;
  const i = desk.findIndex(t => t.key === dragging), j = desk.findIndex(t => t.key === dest);
  if (i > 0 && j > 0) {
    desk.splice(j,0,desk.splice(i,1)[0]);
    renderTabs();
    remember();
  }
});
document.addEventListener("auxclick", e => {
  const k = e.target.closest(".sheet")?.dataset.key;
  if (e.button === 1 && k && k !== "0") prune(t => t.key !== k);
});
document.addEventListener("contextmenu", e => {
  const k = e.target.closest(".sheet")?.dataset.key;
  if (k) { e.preventDefault(); tabOptions(desk.find(t => t.key === k)); }
});
document.addEventListener("touchstart", e => {
  touch = mobile.matches && !dialog.open && e.touches.length === 1 &&
    !e.target.closest("input,select,dialog") ? e.touches[0] : null;
}, {passive:true});
document.addEventListener("touchend", e => {
  if (!touch || dialog.open) return;
  const dx = e.changedTouches[0].clientX - touch.clientX;
  const dy = e.changedTouches[0].clientY - touch.clientY;
  touch = null;
  if (Math.abs(dx) < 75 || Math.abs(dx) < 2*Math.abs(dy)) return;
  if ($("#shell").classList.contains("open")) {
    if (dx < 0) drawer(false);
  } else if (route !== "market") activate(desk[desk.indexOf(current) - Math.sign(dx)]);
}, {passive:true});
window.addEventListener("pagehide", () => { if (state.resume) { remember(); save(); } });
