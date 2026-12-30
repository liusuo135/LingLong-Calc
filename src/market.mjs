const catalogName = () => L("玲珑工坊 · 分类目录", "LingLong Workshop · Categories");
let tab = "categories",
  selecting = false;
const filters = new Map();
const layoutKey = () => (tab === "categories" ? "categoryView" : "layout");

function market() {
  head(
    L("插件市场", "Marketplace"),
    iconBtn("queue", "queue", L("安装队列", "Install queue")) +
      iconBtn("marketMenu", "dots", L("市场工具", "Market tools")),
  );
  const tabs = {
    categories: L("分类", "Categories"),
    browse: L("探索", "Explore"),
    local: L("已安装", "Installed"),
    updates: L("更新", "Updates"),
  };
  const categoryTab = tab === "categories";
  const layout = state[layoutKey()];
  const query = filters.get(tab) || "";
  page.innerHTML =
    '<div class="wrap shop' +
    (selecting ? " picking" : "") +
    '">' +
    '<div class="shopHeader"><nav class="shopTabs">' +
    Object.entries(tabs)
      .map(([k, n]) => btn("tab", n, "", "tab" + (tab === k ? " active" : ""), k))
      .join("") +
    "</nav>" +
    '<div class="tools' +
    (categoryTab ? " categoryTools" : "") +
    '"><label>' +
    ico("search") +
    L(
      '<input type="search" id="filter" aria-label="筛选插件" placeholder="搜索分类或工具" value="',
      '<input type="search" id="filter" aria-label="Filter plugins" placeholder="Search categories" value="',
    ) +
    esc(query) +
    '"></label>' +
    (tab === "browse"
      ? ""
      : ["grid", "list"]
          .map((k) =>
            iconBtn(
              "layout",
              k,
              k === "grid" ? L("平铺", "Grid") : L("列表", "List"),
              k,
              layout === k ? "view on" : "view",
            ),
          )
          .join("")) +
    btn("multi", selecting ? L("取消", "Cancel") : L("多选", "Select"), "", selecting ? "primary" : "soft") +
    "</div></div>" +
    '<div id="categories"></div><div id="listing" aria-live="polite"></div><div id="tray"></div></div>';
  for (const button of all(".tools .view,.shopTabs button"))
    button.setAttribute("aria-pressed", button.dataset.id === (button.dataset.do === "tab" ? tab : layout));
  if (categoryTab) {
    loadDirectory();
    showDirectory();
  } else listing();
  if (selecting) selectionTray();
}
function listing() {
  if (tab === "browse") {
    const q = normalize($("#filter").value);
    $("#listing").innerHTML = normalize("数学 百分比计算器 math percentage calculator %").includes(q)
      ? percentCard() : L("<p>没有匹配的插件</p>", "<p>No matching plugins</p>");
    return;
  }
  const local = tab === "local";
  const empty = local
    ? L("还没有安装插件", "No installed plugins")
    : tab === "updates"
      ? L("暂无可用更新", "No updates available")
      : L("市场暂无插件", "No plugins yet");
  $("#listing").innerHTML =
    '<div class="empty box">' +
    ico("market") +
    "<h3>" +
    empty +
    "</h3>" +
    (local
      ? btn("tab", L("浏览市场", "Browse plugins"), "", "soft", "categories")
      : btn("tab", L("浏览分类", "Browse categories"), "", "soft", "categories")) +
    "</div>";
}
function selectionTray() {
  const actions =
    tab === "local"
      ? [L("升级", "Update"), L("启用", "Enable"), L("禁用", "Disable"), L("卸载", "Uninstall")]
      : [tab === "updates" ? L("更新", "Update") : L("安装", "Install")];
  $("#tray").innerHTML =
    '<div class="batch"><label class="pick"><input type="checkbox" disabled aria-label="' +
    L("全选", "Select all") +
    '"></label><div class="trayText">' +
    L("已选 0 项", "0 selected") +
    "</div>" +
    '<div class="management">' +
    actions.map((label) => "<button disabled>" + label + "</button>").join("") +
    "</div></div>";
}
function marketMenu() {
  pop(
    L("市场工具", "Market tools"),
    "<p>" + catalogName() + "</p>" + btn("refresh", L("刷新", "Refresh"), "refresh", "nav"),
  );
}
function showQueue() {
  pop(
    L("安装队列", "Install queue"),
    '<div id="jobs"><p>' + L("暂无安装或更新任务", "No installations or updates") + "</p></div>",
  );
}

// All badges are simulated. No capability handlers are granted to the demo.
function percentCard() {
  const {name, platforms, capabilities, badges} = percentPreview;
  const group = keys => keys.map(k => badges[k]).sort((a,b) => a.order-b.order).map(d => {
    const text = L(d.zh+" · "+d.description.zh,d.en+" · "+d.description.en);
    return '<button class="ability" aria-label="'+esc(text)+'"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+
      esc(d.icon)+'"/></svg></button>';
  }).join("");
  return '<article class="box percentDemo"><div><h3>'+esc(L(name.zh,name.en))+'</h3>'+
    btn("runPercent",L("试用","Try"),"","primary")+'</div><p>'+
    L("权限演示 · 仅展示全部标识，不会申请权限。","Permission demo · All badges shown. No permissions requested.")+
    '</p><div class="devices">'+group(platforms)+'</div><div>'+group(capabilities)+
    '</div><span class="abilityTip" hidden aria-hidden="true"></span></article>';
}
function clearAbility() {
  const tip = $(".abilityTip");
  if (tip) tip.hidden = true;
}
function explainAbility(e) {
  const badge = e.target.closest(".ability");
  if (!badge) return;
  const tip = $(".abilityTip"), r = badge.getBoundingClientRect();
  tip.textContent = badge.getAttribute("aria-label");
  tip.hidden = false;
  tip.style.left = Math.max(8, Math.min(innerWidth-tip.offsetWidth-8, r.left+(r.width-tip.offsetWidth)/2))+"px";
  tip.style.top = (r.top > tip.offsetHeight+10 ? r.top-tip.offsetHeight-7 : r.bottom+7)+"px";
}
page.addEventListener("pointerover", e => { if (e.pointerType !== "touch") explainAbility(e); });
page.addEventListener("pointerout", e => { if (e.pointerType !== "touch" && e.target.closest(".ability")) clearAbility(); });
page.addEventListener("focusin", explainAbility);
page.addEventListener("focusout", clearAbility);
page.addEventListener("click", explainAbility);
page.addEventListener("scroll", clearAbility);
document.addEventListener("pointerdown", clearAbility);
document.addEventListener("keydown", e => { if (e.key === "Escape") clearAbility(); });
window.addEventListener("resize", clearAbility);
