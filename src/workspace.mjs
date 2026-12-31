const desk = [{ key: "0", name: "", calc: new Calculator() }];
let serial = 0,
  current = desk[0];
const tabName = (t) => t.name;

function remember() {
  state.tabs = state.resume ? desk.slice(1).map(({name,packageId}) => ({name,packageId})) : [];
  state.selected = state.resume ? desk.indexOf(current) : 0;
  save();
}
function addTab(name) {
  const key = String(++serial);
  const t = { key, name: name || desk[0].name + " " + (serial + 1), calc: new Calculator() };
  desk.push(t);
  return t;
}
function navigate(next) {
  dialog.close();
  drawer(false);
  if (next !== "market") {
    facets.clear();
    sourceFilter = "";
    selecting = false;
    chosen.clear();
  }
  route = next === "home" && current.plugin ? "plugin" : next;
  page.style.display = route === "plugin" ? "none" : "";
  page.className = route;
  syncPlugins();
  page.scrollTop = 0;
  sidebar();
  if (next === "market") market();
  else home();
}
function activate(t) {
  if (!t) return;
  current = t;
  navigate("home");
  remember();
}
function bootDesk() {
  const rows = [desk[0]];
  for (const {name,packageId} of state.tabs) {
    try { rows.push(packageId ? installedTab(packageId,name) : addTab(name)); }
    catch { rows.push(null); }
  }
  current = rows[state.selected] || desk[0];
  navigate("home");
}
function prune(keep) {
  const index = desk.indexOf(current);
  for (let i = desk.length - 1; i > 0; i--) {
    if (keep(desk[i], i)) continue;
    desk[i].plugin?.dispose();
    desk.splice(i, 1);
  }
  if (!desk.includes(current)) {
    if (route !== "market") return activate(desk[Math.min(index, desk.length - 1)]);
    current = desk[0];
  }
  dialog.close();
  renderTabs();
  remember();
}
function renderTabs() {
  const rail = $("#rail");
  if (!rail) return;
  rail.innerHTML = desk
    .map(
      (t) =>
        '<div class="sheet' +
        (current === t && route !== "market" ? " selected" : "") +
        '" data-key="' +
        t.key +
        '" draggable="' +
        (t !== desk[0]) +
        '">' +
        btn("switch", tabName(t), tabIcon(t), "tabname", t.key) +
        (t !== desk[0] ? iconBtn("dismiss", "close", L("关闭 ", "Close ") + tabName(t), t.key) : "") +
        "</div>",
    )
    .join("");
  $("#count").textContent = desk.length;
  $("#rail .selected")?.scrollIntoView({ inline: "nearest", block: "nearest" });
}
function head(title, actions = "") {
  $("header").innerHTML =
    iconBtn("toggle", "panel", L("切换侧栏", "Toggle sidebar")) +
    L(
      '<nav id="rail" aria-label="已打开的计算器"></nav><b class="phoneTitle">',
      '<nav id="rail" aria-label="Open calculators"></nav><b class="phoneTitle">',
    ) +
    esc(title) +
    "</b>" +
    iconBtn("search", "plus", L("打开计算器", "Open calculator"), "", "desktopAdd") +
    L(
      '<button id="count" data-do="tabs" aria-label="标签页"></button>',
      '<button id="count" data-do="tabs" aria-label="Tabs"></button>',
    ) +
    actions;
  renderTabs();
}
function tabList() {
  pop(
    L("已打开的计算器", "Open calculators"),
    desk
      .map(
        (t) =>
          '<div class="row">' +
          btn(
            "switch",
            tabName(t),
            tabIcon(t),
            "nav grow" + (t === current && route !== "market" ? " on" : ""),
            t.key,
          ) +
          (t !== desk[0]
            ? iconBtn("options", "dots", L("标签操作", "Tab options"), t.key) +
              iconBtn("dismiss", "close", L("关闭 ", "Close ") + tabName(t), t.key)
            : "") +
          "</div>",
      )
      .join("") + btn("search", L("打开计算器", "Open calculator"), "plus", "nav"),
  );
}
function tabOptions(t) {
  pop(
    L("标签页", "Tabs"),
    (t !== desk[0]
      ? L(
          '<input id="newTitle" maxlength="40" aria-label="标签名" value="',
          '<input id="newTitle" maxlength="40" aria-label="Tab name" value="',
        ) +
        esc(tabName(t)) +
        '">' +
        (t.packageId ? favoriteButton(t.packageId) : "") +
        btn("rename", L("重命名", "Rename"), "", "nav", t.key) +
        (t.plugin ? "" : btn("duplicate", L("新建独立副本", "Duplicate"), "plus", "nav", t.key))
      : "") +
      btn("others", L("关闭其他标签页", "Close other tabs"), "", "nav", t.key) +
      btn("right", L("关闭右侧标签页", "Close tabs to the right"), "", "nav", t.key),
  );
}
function drawer(open) {
  $("#shell").classList.toggle("open", open);
  $("main").inert = open && mobile.matches;
  if (open) $("aside .search")?.focus();
}
mobile.addEventListener("change", () => drawer(false));
let dragging, touch;
document.addEventListener("dragstart", (e) => {
  dragging = e.target.closest(".sheet")?.dataset.key;
  if (dragging) e.dataTransfer.setData("text/plain", dragging);
});
document.addEventListener("dragend", () => (dragging = null));
document.addEventListener("drop", (e) => {
  const dest = e.target.closest(".sheet")?.dataset.key;
  if (dragging && dest) e.preventDefault();
  const i = desk.findIndex((t) => t.key === dragging),
    j = desk.findIndex((t) => t.key === dest);
  if (i > 0 && j > 0) {
    desk.splice(j, 0, desk.splice(i, 1)[0]);
    renderTabs();
    remember();
  }
});
document.addEventListener("auxclick", (e) => {
  const k = e.target.closest(".sheet")?.dataset.key;
  if (e.button === 1 && k && k !== "0") prune((t) => t.key !== k);
});
document.addEventListener("contextmenu", (e) => {
  const k = e.target.closest(".sheet")?.dataset.key;
  if (k) {
    e.preventDefault();
    tabOptions(desk.find((t) => t.key === k));
  }
});
document.addEventListener(
  "touchstart",
  (e) => {
    touch =
      mobile.matches && !dialog.open && e.touches.length === 1 && !e.target.closest("input,select,dialog")
        ? e.touches[0]
        : null;
  },
  { passive: true },
);
document.addEventListener(
  "touchend",
  (e) => {
    if (!touch || dialog.open) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    const dy = e.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) < 75 || Math.abs(dx) < 2 * Math.abs(dy)) return;
    if ($("#shell").classList.contains("open")) {
      if (dx < 0) drawer(false);
    } else if (route !== "market") activate(desk[desk.indexOf(current) - Math.sign(dx)]);
  },
  { passive: true },
);
document.addEventListener("dragover", (e) => {
  if (dragging && e.target.closest(".sheet")) e.preventDefault();
});
