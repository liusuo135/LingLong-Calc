const catalogName = () => L("玲珑工坊 · 插件市场", "LingLong Workshop · Marketplace");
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
  } else {
    if (tab !== "local") loadDirectory();
    listing();
  }
  if (selecting) selectionTray();
}
function marketMenu() {
  pop(
    L("市场工具", "Market tools"),
    "<p>" + catalogName() + "</p>" + btn("refresh", L("刷新", "Refresh"), "refresh", "nav"),
  );
}
let marketItems = [], marketError = false;
const pluginsFor = n => marketItems.filter(item => item.category === n.id);
function matchingPlugins(q) {
  return marketItems.filter(item => directory?.allNodes.has(item.category) && normalize([item.name.zh, item.name.en, item.id,
    item.description?.zh,item.description?.en,pathOf(directory.allNodes.get(item.category))].join(" ")).includes(normalize(q)));
}
async function marketFile(path, signal) {
  const res = await fetch(catalogBase + path, {
    signal, cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer",
  });
  if (!res.ok || res.redirected) throw Error("Market file unavailable");
  return res;
}
async function loadPlugins(signal) {
  const json = async path => (await marketFile(path, signal)).json();
  const [{items}, badges] = await Promise.all([json("index.json"), json("capabilities.json")]);
  const seen = new Set();
  const rows = items.filter(r => {
    if (!r || typeof r.id !== "string" || !/^[a-z0-9][a-z0-9._-]*$/.test(r.id) ||
        seen.has(r.id) || r.manifest !== "plugins/"+r.id+"/manifest.json" ||
        r.entry !== "plugins/"+r.id+"/index.html") return false;
    seen.add(r.id);
    return true;
  });
  const results = await Promise.allSettled(rows.map(async row => {
    const {id,category,name,platforms,capabilities=[],version,sha256,description,author,permissionDemo} = await json(row.manifest);
    if (typeof version !== "string" || !versionPattern.test(version) || !/^[a-f0-9]{64}$/.test(sha256) || id !== row.id || category !== row.category || !Array.isArray(platforms) ||
        !Array.isArray(capabilities) || ![name.zh,name.en].every(v => typeof v === "string" && v.trim()))
      throw Error("Invalid manifest");
    for (const key of [...platforms,...capabilities]) {
      const badge = badges[key];
      if (!badge?.description || typeof badge.icon !== "string" ||
          !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(badge.icon))
        throw Error("Invalid badge");
    }
    return {id,category,name,platforms,capabilities,version,sha256,description,author,permissionDemo,
      badges:Object.fromEntries([...platforms,...capabilities].map(k => [k,badges[k]])),entry:row.entry};
  }));
  const valid = results.filter(r => r.status === "fulfilled").map(r => r.value);
  if (items.length && !valid.length) throw Error("No readable manifests");
  return valid;
}
function refreshProducts() {
  if (route === "market") {
    if (tab === "categories") showDirectory();
    else listing();
    if (selecting) selectionTray();
  }
  if (dialog.open && $("#jobs")) $("#jobs").innerHTML = queueRows();
}
const foldedStatus = new Set();
function installedGroups(items) {
  return ["disabled", "enabled"].map(status => {
    const disabled = status === "disabled";
    const rows = items.filter(p => !!p.disabled === disabled);
    if (!rows.length) return "";
    const label = disabled ? L("已禁用", "Disabled") : L("已启用", "Enabled");
    const check = selecting ? '<label class="pick"><input type="checkbox" data-group-pick aria-label="' +
      label + '"></label>' : "";
    return '<section class="statusGroup" data-status="' + status + '"><div class="statusHead">' +
      check + '<button data-do="foldStatus" data-id="' + status + '" aria-expanded="' +
      !foldedStatus.has(status) + '">' + label + '<small>' + rows.length + '</small>' + ico("more") +
      '</button></div><div' + (foldedStatus.has(status) ? " hidden" : "") + '>' +
      productCards(rows) + '</div></section>';
  }).join("");
}
function listing() {
  const q = normalize($("#filter").value);
  let items = tab === "local" ? [...installed.values()].filter(p =>
    normalize([p.name.zh,p.name.en,p.id,p.description?.zh,p.description?.en].join(" ")).includes(q)) : matchingPlugins(q);
  if (tab === "updates") items = items.filter(p => hasUpdate(p.id));
  $("#listing").innerHTML = tab === "local" && items.length ? installedGroups(items) : productCards(items);
}
function productCards(items, silent=false) {
  if (items.length) return '<div class="products'+(tab !== "categories" && state.layout === "grid" ? " cards" : "")+'">'+items.map(productCard).join("")+'</div>';
  if (silent) return "";
  if (tab !== "local" && loading) return L("正在读取插件…","Loading plugins…");
  if (tab !== "local" && marketError)
    return L("无法读取插件市场","Marketplace unavailable") + btn("refresh",L("重试","Retry"));
  const msg = $("#filter").value ? L("没有匹配的插件","No matches") :
    tab === "local" ? L("还没有安装插件","No installed plugins") :
    tab === "updates" ? L("暂无可用更新","No updates available") : L("市场暂无插件","No plugins yet");
  return '<div class="empty box">'+ico("market")+"<h3>"+msg+"</h3>"+
    btn("tab",L("浏览分类","Browse categories"),"","soft","categories")+"</div>";
}
function badge(p,k) {
  const d = p.badges[k];
  return '<svg viewBox="0 0 24 24" aria-label="'+esc(L(d.zh,d.en))+'"><path d="'+esc(d.icon)+'"/></svg>';
}
function actionFor(id) {
  const old = installed.get(id);
  if (busy(id)) return btn("queue",jobLabel(jobs.get(id)));
  if (!old || hasUpdate(id)) return btn("install",old ? L("升级","Update") : L("安装","Install"),"","",id);
  return old.disabled ? btn("enable",L("启用","Enable"),"","",id) : btn("openPackage",L("打开","Open"),"","",id);
}
function productCard(p) {
  const id = p.id, old = installed.get(id);
  const versionText = hasUpdate(id) ? "v"+old.version+" → "+remote(id).version :
    (old?.disabled ? L("已禁用 · ","Disabled · ") : "") + (tab === "local" ? "v"+p.version+" · " : "") +
    (L(p.description?.zh,p.description?.en) || "v"+p.version);
  const check = selecting ? '<label class="pick"><input type="checkbox" data-pick="'+id+'" aria-label="'+esc(pluginName(p))+'"'+
    (chosen.has(id) ? " checked" : "")+(busy(id) || (tab !== "local" && old && !hasUpdate(id)) ? " disabled" : "")+'></label>' : "";
  const tile = directory?.allNodes.get(p.category);
  return '<article>'+check+'<button class="product" data-do="packageDetail" data-id="'+id+'"><span class="tile">'+
    (tile ? art({...tile,ink:"#ffffff"}) : ico("calc"))+'</span><span class="productText"><strong>'+
    esc(pluginName(p))+'</strong><small>'+esc(versionText)+'</small><span class="badgeStrip">'+
    p.platforms.map(k => badge(p,k)).join("")+(p.capabilities.includes("network") ? badge(p,"network") : "")+
    '</span></span></button><div class="productActions">'+
    (selecting ? "" : (p.capabilities.length ? btn("permissions",L("查看权限","Permissions"),"","permissionLink",id) : "")+actionFor(id))+
    '</div></article>';
}
function packageInfo(id) {
  return tab === "local" ? installed.get(id) : remote(id) || installed.get(id);
}
function packageDetail(id) {
  const p = packageInfo(id), old = installed.get(id);
  if (!p) return;
  pop(pluginName(p),'<p>'+esc(L(p.description?.zh,p.description?.en) || "")+'</p><small>'+
    esc([p.author,"v"+p.version].filter(Boolean).join(" · "))+'</small><p>'+
    p.platforms.map(k => badge(p,k)+" "+esc(L(p.badges[k].zh,p.badges[k].en))).join("　")+'</p>'+
    (p.capabilities.length ? btn("permissions",L("查看权限与功能","Permissions and features")+" ("+p.capabilities.length+")","more","nav",id) : "")+
    '<div class="packageActions">'+actionFor(id)+
    (old && !busy(id) ? (hasUpdate(id) && !old.disabled ? btn("openPackage",L("打开","Open"),"","",id) : "")+
      (!old.disabled ? btn("disable",L("禁用","Disable"),"","",id) : hasUpdate(id) ? btn("enable",L("启用","Enable"),"","",id) : "")+
      btn("remove",L("卸载","Uninstall"),"","",id) : "")+'</div>');
}
function showPermissions(id) {
  const p = packageInfo(id);
  if (!p) return;
  let html = '<p>'+esc(pluginName(p))+'</p>'+(p.permissionDemo ?
    '<p>'+L("仅演示全部标识。此插件不申请任何设备或网络权限。","Demo badges only. No device or network permissions are requested.")+'</p>' : "");
  for (const files of [false,true]) {
    const keys = p.capabilities.filter(k => ["import","export","template"].includes(k) === files);
    if (!keys.length) continue;
    html += "<h3>"+(files ? L("文件功能","File features") : L("声明的能力","Declared capabilities"))+"</h3>"+
      keys.map(k => {
        const d = p.badges[k];
        return '<div class="permissionRow">'+badge(p,k)+'<div>'+esc(L(d.zh,d.en))+
          '<br><small>'+esc(L(d.description.zh,d.description.en))+'</small></div></div>';
      }).join("");
  }
  pop(L("权限与功能","Permissions and features"),html+btn("packageDetail",L("插件详情","Details"),"","soft",id));
  dialog.scrollTop = 0;
}
function jobLabel(j) {
  return {waiting:L("排队中","Queued"),downloading:L("下载中","Downloading"),done:L("已完成","Done"),
    failed:L("下载失败","Download failed"),integrity:L("文件校验失败","Integrity check failed"),
    storage:L("保存失败","Storage error"),cancelled:L("已取消","Cancelled")}[j.status];
}
function queueRows() {
  return [...jobs.values()].map(j => '<div class="row"><span class="grow">'+esc(pluginName(j.item))+
    '<br><small>'+jobLabel(j)+'</small></span>'+(busy(j.item.id) ? btn("cancelJob",L("取消","Cancel"),"","soft",j.item.id) :
      j.status !== "done" ? btn("install",L("重试","Retry"),"","soft",j.item.id) : "")+'</div>').join("") ||
    L("<p>暂无安装或更新任务</p>","<p>No installations or updates</p>");
}
function showQueue() {
  pop(L("安装队列","Install queue"),'<div id="jobs">'+queueRows()+'</div>');
}
function eligible(id,action) {
  const p = installed.get(id);
  if (busy(id)) return false;
  if (action === "update") return hasUpdate(id);
  if (action === "install") return !p && !!remote(id);
  return !!p && (action === "remove" || (action === "enable") === p.disabled);
}
function selectionTray() {
  const boxes = all("[data-pick]:enabled");
  for (const id of chosen) if (!boxes.some(b => b.dataset.pick === id)) chosen.delete(id);
  const actions = {install:L("安装","Install"),update:L("升级","Update"),enable:L("启用","Enable"),
    disable:L("禁用","Disable"),remove:L("卸载","Uninstall")};
  const keys = tab === "local" ? ["update","enable","disable","remove"] : tab === "updates" ? ["update"] :
    boxes.some(b => hasUpdate(b.dataset.pick)) ? ["install","update"] : ["install"];
  $("#tray").innerHTML = '<div class="batch"><label class="pick"><input id="allPackages" type="checkbox" aria-label="'+
    L("全选","Select all")+'"></label><div class="trayText">'+L("已选 ","Selected ")+chosen.size+
    '</div><div class="management">'+keys.map(k => btn("bulk",actions[k],"","",k,
      ![...chosen].some(id => eligible(id,k)))).join("")+'</div></div>';
  const toggle = $("#allPackages");
  toggle.disabled = !boxes.length;
  toggle.checked = boxes.length > 0 && chosen.size === boxes.length;
  toggle.indeterminate = chosen.size > 0 && !toggle.checked;
  for (const group of all("[data-group-pick]")) {
    const rows = [...group.closest(".statusGroup").querySelectorAll("[data-pick]:enabled")];
    const count = rows.filter(box => box.checked).length;
    group.disabled = !rows.length;
    group.checked = count > 0 && count === rows.length;
    group.indeterminate = count > 0 && !group.checked;
  }
}
