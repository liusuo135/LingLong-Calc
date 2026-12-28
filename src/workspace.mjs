// Tabs keep their own input fields and plugin revision until closed.
const desk = [{ key: "0", name: L("基础计算器","Calculator") }];
let serial = 0, current = desk[0], saveTimer;
const usable = id => installed(id) && !pref(id).disabled;
const openTabs = id => desk.filter(t => t.pkg?.id === id);
const tabName = t => t.name || local(t.pkg).name;
function remember() {
  if (route === "plugin" && current.pkg) {
    current.values = Object.fromEntries(all("[data-field]").map(e => [e.dataset.field, e.manualValue??e.value]));
    current.scroll = page.scrollTop;
    current.expanded = all(".results details").map(d => d.open);
  }
  if (!state.resume) return;
  state.session = {
    selected: Math.max(0, desk.indexOf(current)),
    tabs: desk.slice(1).map(t => ({
      id: t.pkg.id, version: t.pkg.version, name: t.name, values: t.values, units:t.units, exact:t.exact, book:t.book,noPlot:t.noPlot,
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
  const t = { key: String(++serial), pkg, name: "", values: {}, units:{...pref(id).units}, exact:{} };
  for(const f of pkg.inputs) if(f.control?.remember && own(pref(id).defaults||{},f.id))
    t.values[f.id]=pref(id).defaults[f.id];
  if (old.length) {
    let n = 2;
    do t.name = local(pkg).name + " " + n++;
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
      if (row.version === t.pkg.version) { t.book=row.book;t.noPlot=row.noPlot;t.values = row.values; t.units={...row.units};t.exact={...row.exact}; }
    }
    activate(desk[session.selected] || desk[0]);
  } else {
    const start = state.folders.find(f => f.key === state.startFolder);
    if (start) openGroup(start, false);
    else activate(desk[0]);
  }
}
function prune(keep,closeDialog=true) {
  const index = desk.indexOf(current);
  for (let i = desk.length - 1; i > 0; i--) if (!keep(desk[i],i)) desk.splice(i,1);
  if (!desk.includes(current)) {
    if (route !== "market") return activate(desk[Math.min(index, desk.length-1)]);
    current = desk[0];
  }
  if(closeDialog)dialog.close();
  renderTabs();
  remember();
}
function renderTabs() {
  const rail = $("#rail");
  if (!rail) return;
  rail.innerHTML = desk.map(t =>
    '<div class="sheet' + (current === t && route !== "market" ? " selected" : "") +
    '" data-key="' + t.key + '" draggable="' + !!t.pkg + '">' +
    btn("switch", tabName(t), t.pkg?.icon || "calc", "tabname", t.key) + globe(t.pkg) +
    (t.pkg ? iconBtn("dismiss","close",L("关闭 ","Close ") + tabName(t),t.key) : "") + "</div>"
  ).join("");
  $("#count").textContent = desk.length;
  $("#rail .selected")?.scrollIntoView({inline:"nearest",block:"nearest"});
}
function head(title, actions = "") {
  $("header").innerHTML = iconBtn("toggle","panel",L("切换侧栏","Toggle sidebar")) +
    L('<nav id="rail" aria-label="已打开的计算器"></nav><b class="phoneTitle">','<nav id="rail" aria-label="Open calculators"></nav><b class="phoneTitle">') +
    esc(route === "plugin" ? tabName(current) : title) + '</b>' +
    iconBtn("search","plus",L("打开计算器","Open calculator"),"","desktopAdd") +
    L('<button id="count" data-do="tabs" aria-label="标签页"></button>','<button id="count" data-do="tabs" aria-label="Tabs"></button>') + actions;
  renderTabs();
}
function tabList() {
  pop(L("已打开的计算器","Open calculators"), desk.map(t =>
    '<div class="row">' + btn("switch", tabName(t), t.pkg?.icon || "calc",
      "nav grow" + (t === current && route !== "market" ? " on" : ""),t.key) + globe(t.pkg) +
    (t.pkg ? iconBtn("options","dots",L("标签操作","Tab options"),t.key) +
      iconBtn("dismiss","close",L("关闭 ","Close ") + tabName(t),t.key) : "") + "</div>"
  ).join("") + btn("search",L("打开计算器","Open calculator"),"plus","nav"));
}
function tabOptions(t) {
  pop(L("标签页","Tabs"), (t.pkg ?
    L('<input id="newTitle" maxlength="40" aria-label="标签名" value="','<input id="newTitle" maxlength="40" aria-label="Tab name" value="') +
    esc(tabName(t)) + '">' + btn("rename",L("重命名","Rename"),"","nav",t.key) +
    btn("duplicate",L("新建独立副本","Duplicate"),"plus","nav",t.key) : "") +
    btn("others",L("关闭其他标签页","Close other tabs"),"","nav",t.key) +
    btn("right",L("关闭右侧标签页","Close tabs to the right"),"","nav",t.key));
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
    !e.target.closest("input,select,dialog,.plot,#ledger") ? e.touches[0] : null;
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
