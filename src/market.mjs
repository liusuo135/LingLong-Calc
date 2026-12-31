const catalogName = () => !state.feed ? L("已断开市场来源","Marketplace disconnected") :
  state.feed !== officialBase ? L("自定义来源 · ","Custom source · ")+esc(new URL(state.feed).host) : L("玲珑工坊 · 插件市场", "LingLong Workshop · Marketplace");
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
    filterButton() +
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
const pluginsFor = n => marketItems.filter(item => matchesFacets(item) &&
  directory?.allNodes.get(item.category)?.line.some(parent => parent.id === n.id));
function matchingPlugins(q) {
  return marketItems.filter(item => matchesFacets(item) && directory?.allNodes.has(item.category) && normalize([item.name.zh, item.name.en, item.id,
    item.description?.zh,item.description?.en,pathOf(directory.allNodes.get(item.category))].join(" ")).includes(normalize(q)));
}
async function marketFile(path, signal) {
  if (!state.feed) throw Error("No market source");
  const res = await fetch(state.feed + path, {
    redirect: "error",
    signal, cache: "no-cache", credentials: "omit", referrerPolicy: "no-referrer",
  });
  if (!res.ok || res.redirected) throw Error("Market file unavailable");
  return res;
}
async function loadPlugins(signal) {
  const source = state.feed;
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
    const {id,category,name,platforms,capabilities=[],version,sha256,description,author,permissionDemo,details,changes,icon,resources={}} = await json(row.manifest);
    if (typeof version !== "string" || !versionPattern.test(version) || !/^[a-f0-9]{64}$/.test(sha256) || id !== row.id || category !== row.category || !Array.isArray(platforms) ||
        !Array.isArray(capabilities) || ![name.zh,name.en].every(v => typeof v === "string" && v.trim()))
      throw Error("Invalid manifest");
    if (!resources || typeof resources !== "object" || Array.isArray(resources) ||
        Object.entries(resources).some(([path,hash]) =>
          !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(?:\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)*$/.test(path) ||
          typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash))) throw Error("Invalid resources");
    for (const key of [...platforms,...capabilities]) {
      if (typeof key !== "string") throw Error("Invalid capability");
      const badge = badges[key];
      if (!badge?.description || typeof badge.icon !== "string" ||
          !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(badge.icon))
        throw Error("Invalid badge");
    }
    return {source,resources,icon:iconPath(icon),id,category,name,platforms,capabilities,version,sha256,description,author,permissionDemo,details,changes,
      first:row.first, updated:row.updated,
      badges:Object.fromEntries([...platforms,...capabilities].map(k => [k,badges[k]])),entry:row.entry};
  }));
  const valid = results.filter(r => r.status === "fulfilled").map(r => r.value);
  if (items.length && !valid.length) throw Error("No readable manifests");
  return {items:valid,badges};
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
    const check = pickBox(rows,label);
    return '<section class="statusGroup" data-status="' + status + '"><div class="statusHead">' +
      check + '<button data-do="foldStatus" data-id="' + status + '" aria-expanded="' +
      !foldedStatus.has(status) + '">' + label + '<small>' + rows.length + '</small>' + ico("more") +
      '</button></div><div' + (foldedStatus.has(status) ? " hidden" : "") + '>' +
      productCards(rows) + '</div></section>';
  }).join("");
}
let sourceFilter = "";
const installSource = p => p.source === "local" ? "local" : "market";
const sourceLabel = key => key === "local" ? L("本地导入","Local import") : L("插件市场","Marketplace");
const filterCount = () => facets.size + Number(tab === "local" && !!sourceFilter);
function installedLabel(p) {
  const key = installSource(p);
  const other = !marketError && !offline && !loading && remote(p.id);
  const compare = other && other.source === state.feed &&
    (key === "local" || other.version !== p.version) ?
    L("市场 v","Market v")+other.version : "";
  return '<span class="installMeta"><span class="originTag '+key+'">'+sourceLabel(key)+
    '</span><span>v'+esc(p.version)+'</span>'+(compare ? '<span>'+esc(compare)+'</span>' : "")+'</span>';
}
function listing() {
  const q = normalize($("#filter").value);
  let items = tab === "local" ? [...installed.values()].filter(p => matchesFacets(p) &&
    normalize([p.name.zh,p.name.en,p.id,p.description?.zh,p.description?.en].join(" ")).includes(q)) : matchingPlugins(q);
  if (tab === "updates") items = items.filter(p => hasUpdate(p.id));
  if (tab === "browse" && !q && items.length) {
    $("#listing").innerHTML = rankings(items);
    return;
  }
  $("#listing").innerHTML = tab === "local" && items.length ? installedGroups(items) : productCards(items);
}
function productCards(items, silent=false) {
  if (items.length) return '<div class="products'+(tab !== "categories" && state.layout === "grid" ? " cards" : "")+'">'+items.map(productCard).join("")+'</div>';
  if (silent) return "";
  if (tab !== "local" && !state.feed) return disconnectedSource();
  if (tab !== "local" && loading) return L("正在读取插件…","Loading plugins…");
  if (tab !== "local" && marketError)
    return L("无法读取插件市场","Marketplace unavailable") + btn("refresh",L("重试","Retry"));
  const msg = filterCount() || $("#filter").value ? L("没有匹配的插件","No matches") :
    tab === "local" ? L("还没有安装插件","No installed plugins") :
    tab === "updates" ? L("暂无可用更新","No updates available") : L("市场暂无插件","No plugins yet");
  return '<div class="empty box">'+ico("market")+"<h3>"+msg+"</h3>"+
    (filterCount() ? btn("clearOptions",L("清除筛选","Clear filters"),"","soft") : btn("tab",L("浏览分类","Browse categories"),"","soft","categories"))+"</div>";
}
function badge(p,k) {
  const d = p.badges[k];
  return '<svg viewBox="0 0 24 24" aria-label="'+esc(L(d.zh,d.en))+'"><path d="'+esc(d.icon)+'"/></svg>';
}
function cardBadges(p) {
  const byOrder = (a,b)=>p.badges[a].order-p.badges[b].order;
  const devices = [...new Set(p.platforms)].sort(byOrder).slice(0,2);
  const features = [...new Set(p.capabilities)].filter(k=>p.badges[k]?.group==="capability").sort(byOrder);
  return [...devices, ...features.slice(0, 2)].map(k => badge(p,k)).join("");
}
function actionFor(id) {
  const old = installed.get(id);
  if (busy(id)) return btn("queue",jobLabel(jobs.get(id)));
  if (!old || hasUpdate(id)) return btn("install",old ? L("升级","Update") : L("安装","Install"),"","",id);
  return old.disabled ? btn("enable",L("启用","Enable"),"","",id) : btn("openPackage",L("打开","Open"),"","",id);
}
function productCard(p, rank, date) {
  const ranked = typeof date === "string";
  const id = p.id, old = installed.get(id);
  const versionText = tab !== "local" && hasUpdate(id) ? "v"+old.version+" → "+remote(id).version :
    (old?.disabled ? L("已禁用 · ","Disabled · ") : "") +
    (L(p.description?.zh,p.description?.en) || "v"+p.version);
  const check = pickBox([p],pluginName(p));
  const managing = selecting && tab === "local";
  const control = managing ? 'data-do="toggleLocal" aria-pressed="'+chosen.has(id)+'" '+(canPick(id) ? "" : "disabled") :
    'data-do="packageDetail"';
  const status = canPick(id) ? "" : "<small>"+(busy(id) ? L("队列中","Queued") :
    old ? L("已安装","Installed") : L("不可选","Unavailable"))+"</small>";
  return '<article'+(old?.disabled ? ' class="disabledPackage"' : '')+'>'+(ranked ? '<b class="rank">'+rank+'</b>' : '')+'<button class="product" ' + control + ' data-id="'+id+'"><span class="tile">'+
    ico(pluginIcon(p))+'</span><span class="productText"><strong>'+
    esc(pluginName(p))+'</strong>'+(tab === "local" ? installedLabel(p) : "")+'<small>'+esc((old?.policy === "pin" ? L("已锁定 · ","Pinned · ") : "")+(ranked && date ? date+" · " : "")+versionText)+'</small><span class="badgeStrip">'+
    cardBadges(p)+
    '</span></span></button><div class="productActions">'+
    (p.capabilities.length ? btn("permissions",L("查看权限","Permissions"),"","permissionLink",id) : "")+actionFor(id)+
    (selecting ? '<div class="pickActions">'+check+status+'</div>' : "")+
    '</div></article>';
}
function packageInfo(id) {
  return tab === "local" ? installed.get(id) : remote(id) || installed.get(id);
}
function packageDetail(id) {
  const p = packageInfo(id), old = installed.get(id);
  if (!p) return;
  const latest = remote(id), meta = old || p;
  const info = latest?.source === (meta.source || officialBase) && latest?.version === meta.version ? latest : meta;
  const path = directory?.allNodes.get(meta.category)?.line || meta.categoryPath || [];
  const text = v => esc(L(v?.zh,v?.en) || "");
  const update = newer(latest,old);
  pop(pluginName(p),(old ? installedLabel(old) : "")+'<p>'+text(info.details || info.description)+'</p><small>'+
    esc([meta.author,old ? "" : "v"+meta.version,path.map(labelOf).join(" › ")].filter(Boolean).join(" · "))+
    (info.first ? "<br>"+L("首次上传 ","Uploaded ")+esc(info.first) : "")+
    (info.updated ? " · "+L("最近更新 ","Updated ")+esc(info.updated) : "")+
    (info.changes ? "<br>"+text(info.changes) : "")+
    (update ? "<br>"+L("新版本 ","New version ")+esc(latest.version)+" · "+text(latest.changes) : "")+'</small><p>'+
    p.platforms.map(k => badge(p,k)+" "+esc(L(p.badges[k].zh,p.badges[k].en))).join("　")+'</p>'+
    (p.capabilities.length ? btn("permissions",L("查看权限与功能","Permissions and features")+" ("+p.capabilities.length+")","more","nav",id) : "")+
    (old ? favoriteButton(id)+policySelect(old) : "")+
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
function canPick(id) {
  if (busy(id)) return false;
  if (tab === "local") return installed.has(id);
  if (tab === "updates") return hasUpdate(id);
  return !installed.has(id) && !!remote(id);
}
function pickBox(items, label) {
  if (!selecting) return "";
  const ids = items.map(p => p.id).filter(canPick);
  return '<label class="pick"><input type="checkbox" data-ids="'+ids.join(",")+
    '" aria-label="'+esc(label)+'"'+(ids.length ? "" : " disabled")+'></label>';
}
function reviewPicks() {
  pop(L("已选插件","Selected plugins"),[...chosen].map(id => {
    const p = packageInfo(id);
    return '<div class="row"><span class="grow">'+esc(pluginName(p))+"</span>"+
      btn("unpick",L("移除","Remove"),"","soft",id)+"</div>";
  }).join(""));
}
function selectionTray() {
  for (const id of chosen) if (!canPick(id) || !matchesFacets(tab==="local" ? installed.get(id) : remote(id))) chosen.delete(id);
  const visible = new Set();
  function syncBox(box) {
    const ids = box.dataset.ids.split(",").filter(Boolean);
    const count = ids.filter(id => chosen.has(id)).length;
    box.checked = ids.length > 0 && count === ids.length;
    box.indeterminate = count > 0 && !box.checked;
    return ids;
  }
  for (const box of all(".shop [data-ids]:not(#allPackages)"))
    for (const id of syncBox(box)) visible.add(id);
  for (const button of all('[data-do="toggleLocal"]'))
    button.setAttribute("aria-pressed", String(chosen.has(button.dataset.id)));
  const hidden = [...chosen].filter(id => !visible.has(id)).length;
  const actions = {install:L("安装","Install"),update:L("升级","Update"),enable:L("启用","Enable"),
    disable:L("禁用","Disable"),remove:L("卸载","Uninstall")};
  const keys = tab === "local" ? ["update","enable","disable","remove"] : [tab === "updates" ? "update" : "install"];
  const label = L("全选当前结果","Select all results");
  $("#tray").innerHTML = '<div class="batch"><label class="pick"><input id="allPackages" type="checkbox" data-ids="'+
    [...visible].join(",")+'" aria-label="'+label+'"></label><div class="trayText">'+
    (chosen.size ? btn("reviewPicks",L("已选 ","Selected ")+chosen.size+" ›") : label)+
    (hidden ? "<small>"+L("含隐藏 ","Hidden ")+hidden+"</small>" : "")+'</div>'+
    (chosen.size ? btn("clearPicks",L("清空","Clear"),"","soft")+
      '<div class="management">'+keys.map(k => btn("bulk",actions[k],"","",k,
        ![...chosen].some(id => eligible(id,k)))).join("")+'</div>' : "")+'</div>';
  const toggle = $("#allPackages");
  toggle.disabled = !visible.size;
  syncBox(toggle);
}

let timeline = "first";
const wideRanks = matchMedia("(min-width:1160px)");
wideRanks.addEventListener("change", () => {
  if (route === "market" && tab === "browse") refreshProducts();
});
function rankings(items) {
  const titles = {first:L("最新上传","New arrivals"),updated:L("最近更新","Recently updated")};
  const keys = Object.keys(titles);
  const tabs = wideRanks.matches ? "" : '<div class="timeline">'+keys.map(k =>
    '<button data-do="timeline" data-id="'+k+'" aria-pressed="'+(timeline===k)+'">'+titles[k]+'</button>').join("")+'</div>';
  return tabs+'<div class="ranks">'+(wideRanks.matches ? keys : [timeline]).map(key => {
    const date = p => typeof p[key] === "string" ? p[key] : "";
    const sorted = [...items].sort((a,b) => date(b).localeCompare(date(a)) || a.id.localeCompare(b.id));
    return '<section>'+(wideRanks.matches ? '<h3>'+titles[key]+'</h3>' : '')+
      '<div class="products">'+sorted.slice(0,10).map((p,i)=>productCard(p,i+1,date(p))).join("")+'</div></section>';
  }).join("")+'</div>';
}
function policySelect(p) {
  const modes = {global:L("跟随全局","Global"),on:L("开启","On"),off:L("关闭","Off"),pin:L("锁定版本","Pin version")};
  return '<label class="prefRow">'+L("自动更新","Auto-update")+'<select id="policy" data-id="'+p.id+'" '+
    (busy(p.id) ? "disabled" : "")+'>'+Object.entries(modes).map(([key,title]) =>
      '<option value="'+key+'" '+((p.policy || "global")===key ? "selected" : "")+'>'+title+'</option>').join("")+'</select></label>';
}

let marketBadges=null;
const facets=new Set();
const visibleCategory=n=>!facets.size || pluginsFor(n).length>0;
function matchesFacets(p) {
  if (!p || (tab === "local" && sourceFilter && sourceFilter !== installSource(p))) return false;
  for (const key of facets) {
    if (key===":offline") {
      if (p.capabilities.some(k=>p.badges[k]?.requiresNetwork || marketBadges?.[k]?.requiresNetwork ||
          offlineKeys.has(k))) return false;
    } else if (key===":none") {
      if (p.capabilities.length) return false;
    } else if (!p.platforms.includes(key) && !p.capabilities.includes(key)) return false;
  }
  return true;
}
const offlineKeys=new Set();
function filterButton() {
  const count=filterCount();
  const title=L("筛选","Filters")+(count ? " ("+count+")" : "");
  return '<button data-do="filterOptions" class="icon filterButton'+(count?" on":"")+
    '" aria-haspopup="dialog" title="'+title+'" aria-label="'+title+'">'+ico("funnel")+
    (count?'<b>'+count+'</b>':"")+'</button>';
}
function setFilters(keys, source="") {
  if (tab === "local") sourceFilter = source;
  facets.clear();
  for (const key of keys) facets.add(key);
  if (dialog.open) dialog.close();
  page.scrollTop=0;
  market();
}
async function showFilters() {
  const source=state.feed;
  let local={};
  try { local=(await localMetadata())[2]; } catch { /* Use online and installed metadata. */ }
  if (route!=="market" || dialog.open || source!==state.feed) return;
  const labels=new Map(Object.entries(marketBadges || local));
  for (const p of installed.values())
    for (const [k,d] of Object.entries(p.badges)) if (!labels.has(k)) labels.set(k,d);
  const groups=new Map();
  offlineKeys.clear();
  function checkbox(key) {
    return '<input type="checkbox" value="'+esc(key)+'"'+(facets.has(key)?" checked":"")+'>';
  }
  for (const [key,d] of [...labels].sort((a,b)=>a[1]?.order-b[1]?.order)) {
    if (!["platform","capability"].includes(d?.group) || !d.zh || !d.en ||
        !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(d.icon)) continue;
    const fallback=local[key];
    const section=d.section || fallback?.section;
    if (d.requiresNetwork || fallback?.requiresNetwork) offlineKeys.add(key);
    const name=L(section?.zh,section?.en) ||
      (d.group==="platform"?L("适用设备","Devices"):L("其他能力","Other capabilities"));
    if (!groups.has(name)) groups.set(name,{name,order:section?.order??100,options:[]});
    groups.get(name).options.push('<label title="'+esc(L(d.description?.zh,d.description?.en)||"")+'">'+
      checkbox(key)+'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+esc(d.icon)+'"/></svg>'+
      '<span>'+esc(L(d.zh,d.en))+'</span></label>');
  }
  const body=[...groups.values()].sort((a,b)=>a.order-b.order).map(g=>
    '<h3>'+esc(g.name)+'</h3><div class="filterGrid">'+g.options.join("")+'</div>').join("");
  const origin = tab === "local" ? '<label class="prefRow">'+L("安装来源","Installed from")+
    '<select id="installSource">'+["","market","local"].map(key=>
      '<option value="'+key+'"'+(key===sourceFilter?" selected":"")+'>'+
      (key ? sourceLabel(key) : L("全部来源","All sources"))+'</option>').join("")+'</select></label>' : "";
  pop(L("筛选插件","Filter plugins"),'<div id="filterOptions">'+origin+'<small>'+
    L("插件须满足所有勾选条件，按声明筛选。","Match all selected conditions using plugin declarations.")+
    '</small>'+body+'<label class="prefRow">'+L("仅离线插件（未声明联网）","Offline only (no network declared)")+
    checkbox(":offline")+'</label><label class="prefRow">'+L("无需额外权限（未声明能力）","No declared capabilities")+
    checkbox(":none")+'</label></div><div class="bar filterActions">'+
    btn("clearOptions",L("重置","Reset"),"","soft")+btn("applyOptions",L("确定","Apply"),"","primary")+"</div>");
}
