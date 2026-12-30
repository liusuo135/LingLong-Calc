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
  if (tab === "browse") return previewListing();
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

// Only display declarations. No executable code or device access in the preview.
let preview, previewRequest;
async function getPreview() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const [defs, item] = await Promise.all(["capabilities", "plugins/demo"].map(async name => {
      const r = await fetch(catalogBase + name + ".json", {
        credentials: "omit", referrerPolicy: "no-referrer", cache: "no-cache", signal: controller.signal,
      });
      if (!r.ok) throw Error("Preview unavailable");
      return r.json();
    }));
    const groups = [item.platforms, item.capabilities].map((keys, index) =>
      keys.map(key => {
        const d = defs[key];
        if (d.group !== (index ? "capability" : "platform") ||
            typeof d.icon !== "string" || !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(d.icon) ||
            ![d.zh,d.en,d.description.zh,d.description.en].every(t => typeof t === "string" && t.trim()))
          throw Error("Invalid badge");
        return d;
      }).sort((a,b) => a.order - b.order));
    preview = { item, groups };
  } catch {
    preview = null;
  } finally {
    clearTimeout(timer);
    previewRequest = null;
    if (route === "market" && tab === "browse") previewListing();
  }
}
function previewListing() {
  const box = $("#listing");
  if (!preview) {
    if (preview === undefined) previewRequest ??= getPreview();
    box.innerHTML = '<div class="empty box">' + (previewRequest
      ? L("正在读取示例…", "Loading preview…")
      : L("示例暂时无法加载", "Preview unavailable") + btn("refresh", L("重试","Retry"), "refresh", "soft")) + '</div>';
    return;
  }
  const {item, groups} = preview;
  const query = normalize($("#filter").value);
  const terms = [item.zh,item.en,"示例","demo",...groups.flatMap(g => g.flatMap(d => [d.zh,d.en]))];
  if (!normalize(terms.join(" ")).includes(query)) {
    box.innerHTML = '<div class="empty box">' + L("没有匹配的插件","No matching plugins") + '</div>';
    return;
  }
  const badge = d => {
    const text = L(d.zh + " · " + d.description.zh, d.en + " · " + d.description.en);
    return '<button class="capBadge" aria-label="' + esc(text) +
      '"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + d.icon + '"/></svg></button>';
  };
  box.innerHTML = '<article class="box demoCard"><h3>' + esc(L(item.zh,item.en)) +
    '<small>' + L("示例","Demo") + '</small></h3><p>' +
    L("仅展示能力标识，不会请求权限。", "Badge preview only. No permissions are requested.") +
    '</p>' + groups.map((g,j) => '<section><strong>' +
      (j ? L("插件能力","Capabilities") : L("支持设备","Supported devices")) +
      '</strong><div>' + g.map(badge).join("") + '</div></section>').join("") +
    '<div class="capTip" hidden aria-hidden="true"></div></article>';
}
function hideCapability() {
  const tip = $(".capTip");
  if (tip) tip.hidden = true;
  $(".capBadge.active")?.classList.remove("active");
}
function showCapability(e) {
  const button = e.target.closest(".capBadge");
  if (!button) return;
  hideCapability();
  button.classList.add("active");
  const tip = $(".capTip");
  tip.textContent = button.getAttribute("aria-label");
  tip.hidden = false;
  const r = button.getBoundingClientRect();
  const left = Math.min(innerWidth - tip.offsetWidth - 10, r.left + (r.width - tip.offsetWidth) / 2);
  tip.style.left = Math.max(10,left) + "px";
  tip.style.top = (r.top > tip.offsetHeight + 10 ? r.top - tip.offsetHeight - 7 : r.bottom + 7) + "px";
}
page.addEventListener("pointerover", e => {
  if (e.pointerType !== "touch") showCapability(e);
});
page.addEventListener("pointerout", e => {
  if (e.pointerType !== "touch" && e.target.closest(".capBadge")) hideCapability();
});
page.addEventListener("focusin", showCapability);
page.addEventListener("focusout", hideCapability);
page.addEventListener("click", showCapability);
document.addEventListener("pointerdown", hideCapability);
document.addEventListener("keydown", e => { if (e.key === "Escape") hideCapability(); });
page.addEventListener("scroll", hideCapability);
window.addEventListener("resize", hideCapability);
