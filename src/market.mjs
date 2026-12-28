let timeline="first", tab = "categories",
  query = "",
  category = "",
  sort = "default",
  chosen = new Set(),
  pending = [],
  restoreData = null;
const installed = (id) =>
  own(state.installed, id) ? state.installed[id] : null;
const lookup = (id) => marketMap().get(id) || installed(id);
const tile = (p) =>
  '<div class="tile ' + p.icon + '">' + ico(p.icon) + "</div>";
const labelsOf = p => p.labels ?? [...p.inputs, ...p.outputs].map(f => f.label);
const packageSize = p => p.size ?? bytes(p);
function matches(p, q) {
  return [
    p.name, p.en?.name,...(p.en?.labels||[]),...(p.en?.tags||[]),
    ...p.paths.map(path=>translatedPath(path,true)),...p.paths, p.description, p.en?.description,
    ...p.tags,
    ...labelsOf(p),
  ]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
}
function result(p, isLocal) {
  return (
    '<div class="line">' +
    tile(p) +
    '<div class="spacer">' +
    esc(local(p).name)+globe(p)+fileInfo(p) +
    "<br><small>" +
    esc(translatedPath(p.paths[0])) +
    "</small></div>" +
    (isLocal && openTabs(p.id).length ? iconBtn("newInstance","plus",L("新开独立标签","Open new tab"),p.id) : "") +
    btn(
      isLocal && !pref(p.id).disabled ? "open" : "detail",
      isLocal ? (pref(p.id).disabled ? L("已禁用","Disabled") : L("打开","Open")) : L("查看","View"),
      "",
      "soft",
      p.id,
    ) +
    "</div>"
  );
}
function searchResults() {
  const q = $("#global").value;
  const a = Object.values(state.installed).filter((p) => matches(p, q)),
    b = catalog().filter((p) => !installed(p.id) && matches(p, q));
  $("#matches").innerHTML =
    (a.length
      ? L("<h3>已安装</h3>","<h3>Installed</h3>") + a.map((p) => result(p, true)).join("")
      : "") +
      (b.length
        ? L("<h3>插件市场</h3>","<h3>Marketplace</h3>") + b.map((p) => result(p, false)).join("")
        : "") || L("<p>没有找到匹配的插件</p>","<p>No matching plugins</p>");
}
function selectable(p) {
  if (!compatible(p)) return false;
  return tab === "batchUpdates" ? newer(p) && !pref(p.id).locked : !installed(p.id);
}
function check(list, label) {
  const ids = list.filter(selectable).map((p) => p.id);
  if (!ids.length) return "";
  const count = ids.filter((id) => chosen.has(id)).length;
  return (
    '<input type="checkbox" aria-label="' +
    esc(label) +
    '" data-ids="' +
    ids.join(",") +
    '" ' +
    (count === ids.length ? "checked" : count ? "data-mixed" : "") +
    ">"
  );
}
function action(p) {
  const id = p.id;
  if (!installed(id) && !compatible(p)) return L('<small>不兼容 · API ','<small>Incompatible · API ') + p.api + '</small>';
  if (!installed(id)) return btn("install", L("获取","Get"), "", "primary", id);
  const cfg = pref(id);
  const candidate = lookup(id);
  const open = cfg.disabled ? btn("enable", L("启用","Enable"), "", "soft", id)
    : btn("open", L("打开","Open"), "", "primary", id);
  return open + (cfg.locked ? L('<small class="locked">已锁定</small>','<small class="locked">Pinned</small>')
    : newer(candidate) ? btn("update", L("更新","Update"), "", "soft", id) : "");
}
function card(p, flat) {
  p=local(p);
  const id = p.id, old = installed(id);
  const v = old && newer(lookup(id))
    ? old.version + " → " + lookup(id).version : "v" + (old || p).version;
  const more = old ? iconBtn("detail", "dots", L("管理插件","Manage plugin"), id)
    : btn("detail", L("详情","Details"), "", "soft", id);
  const summary = p.tags.slice(0,3).join(" · ") || p.description;
  const desc = tab === "local" || tab === "updates" ? v + " · " + summary : tab==="browse"&&state.dates?.[id]?state.dates[id][timeline]+" · "+summary:summary;
  if (flat) return '<article><button class="product" data-do="detail" data-id="'+esc(id)+'">'+
    tile(p)+'<span class="productText"><strong>'+esc(p.name)+globe(p)+fileInfo(p)+'</strong><small>'+esc(desc)+
    '</small></span></button><div class="productActions">'+action(p)+'</div></article>';
  return '<div class="line tree-item">' +
        check([p], p.name) +
        btn("detail", p.name, p.icon, "", id) + globe(p)+fileInfo(p)+
        '<span class="spacer"></span>' +
        action(p) +
        (old ? more : "") +
        "</div>";
}
function tree(list, depth = 0, prefix = "") {
  const groups = new Map(),
    leaves = [];
  for (const p of list)
    for (const path of p.paths) {
      if (!(path + "/").startsWith(prefix)) continue;
      const k = path.split("/")[depth];
      if (!k) {
        if (!leaves.includes(p)) leaves.push(p);
        continue;
      }
      if (!groups.has(k)) groups.set(k, new Set());
      groups.get(k).add(p);
    }
  let html = leaves.map(p => card(p, false)).join("");
  for (const [name, set] of groups) {
    const arr = [...set];
    html +=
      '<details open data-path="' + esc(prefix + name) + '"><summary>' +
      ico("more") + catArt(prefix+name) + check(arr, catLabel(prefix+name)) +
      " " +
      esc(catLabel(prefix+name)) +
      " · " +
      arr.length +
      "</summary><div>" +
      tree(arr, depth + 1, prefix + name + "/") +
      "</div></details>";
  }
  return html;
}
function marketItems() {
  if (tab === "local") return Object.values(state.installed);
  if (tab === "updates" || tab === "batchUpdates") return updates();
  return catalog();
}
function inCategory(path) {
  return !category || path === category || path.startsWith(category + "/");
}
function marketMenu() {
  pop(L("市场工具","Market tools"), (catalog().length ? btn("wizard",L("安装向导","Setup wizard"),"tree","nav") : "") +
    btn("choose",L("本地安装与导入","Local install and import"),"up","nav") + btn("source",L("市场来源","Catalog source"),"settings","nav") +
    (state.feed ? btn("refresh",L("检查更新","Check for updates"),"recent","nav") : "") +
    btn("sortBy",sort==="name"?L("恢复默认排序","Default order"):L("按名称排序","Sort by name"),"down","nav") +
    (state.checked ? L("<small>上次同步 ","<small>Last sync ")+new Date(state.synced||state.checked).toLocaleString()+"</small>" : ""));
}
function market() {
  const bulk = tab === "wizard" || tab === "batchUpdates";
  head(L("插件市场","Marketplace"),iconBtn("marketMenu","dots",L("市场工具","Market tools")));
  const tabs = {categories:L("分类","Categories"),browse:L("探索","Explore"),local:L("已安装","Installed"),updates:L("更新","Updates")};
  const count = updates().length;
  const categoryTab = tab === "categories";
  const layout = categoryTab ? state.categoryView : state.layout;
  page.innerHTML = '<div class="wrap shop">' +
    (bulk ? '<div class="row">'+btn("tab",L("返回","Back"),"","soft",tab==="wizard"?"browse":"updates")+
      '<h3>'+(tab==="wizard"?L("安装向导","Setup wizard"):L("批量更新","Bulk updates"))+'</h3>'+
      (tab==="wizard"?btn("wizard",L("方案","Presets"),"","soft"):"<span></span>")+"</div>" :
      '<nav class="shopTabs">'+Object.entries(tabs).map(([k,n])=>
        btn("tab",n+(k==="updates" && count?" "+count:""),"","tab"+(tab===k?" active":""),k)).join("")+"</nav>") +
    '<div class="tools'+(categoryTab?" categoryTools":"")+'"><label>'+ico("search")+L('<input type="search" id="filter" aria-label="筛选插件" placeholder="搜索计算器、分类或功能" value="','<input type="search" id="filter" aria-label="Filter plugins" placeholder="Search calculators and categories" value="')+esc(query)+'"></label>'+
    (!bulk ? ["list","grid"].map(k=>iconBtn("layout",k,k==="grid"?L("网格","Grid"):L("列表","List"),k,
      layout===k?"view on":"view")).join("") : "")+"</div>"+
    (tab==="updates" ? '<div class="bar">'+
      (state.feed?btn("refresh",L("检查更新","Check for updates"),"","soft"):"")+
      (updates().some(p=>!pref(p.id).locked)?btn("tab",L("多选","Select"),"","soft","batchUpdates")+btn("all",L("全部更新","Update all"),"","primary"):"")+"</div>" : "")+
    '<div id="categories"></div><div id="listing"></div></div>';
  listing();
}
function marketChips(items) {
  const names = new Set(items.flatMap(p => p.paths.map(path => path.split("/")[0])));
  if (!names.size) return "";
  return '<div class="chips">' +
    btn("category", L("全部","All"), "", category ? "" : "on") +
    [...names].map(name => btn("category", catLabel(name), "", category === name ? "on" : "", name)).join("") +
    "</div>";
}

const categoryScroll = new Map();
function selectCategory(id) {
  if (tab !== "categories") {
    category = id;
    listing();
    all(".chips button").find(b => b.dataset.id === id)?.scrollIntoView({inline:"nearest",block:"nearest"});
    return;
  }
  // Restore the last group position when returning from a long directory.
  const up = !id || category.startsWith(id + "/");
  if (!query) categoryScroll.set(category, page.scrollTop);
  category = id;
  query = "";
  $("#filter").value = "";
  listing();
  page.scrollTop = up ? categoryScroll.get(id) || 0 : 0;
}
function categoryNav(items) {
  const index = categoryIndex(taxonomy, items);
  const crumbs = category ? category.split("/") : [];
  const prefix = category ? category + "/" : "";
  const needle = query.trim().toLowerCase();
  const overview = state.categoryView === "list";
  const childrenOf = key => index.get(key)?.children || [];
  const keys = needle ? [...index.keys()].filter(key => {
    if (!key || !key.startsWith(prefix)) return false;
    const name = key.split("/").pop();
    return (name + " " + translatedPath(key,true).split("/").pop()).toLowerCase().includes(needle);
  }) : childrenOf(category);
  const trail = category ? '<nav class="crumbs">'+btn("category",L("全部分类","All categories"))+
    crumbs.map((n,i)=>{
      const key = crumbs.slice(0,i+1).join("/");
      return ico("more") + btn("category",catLabel(key),"","",key);
    }).join("")+"</nav>" : "";
  const countText = n => n + L(" 项",n===1?" item":" items");
  function card(key, compact=false) {
    const node = index.get(key);
    const title = needle ? translatedPath(key).split("/").join(" › ") : catLabel(key);
    const size = node.ids.size;
    return '<button data-do="category" style="--ink:'+groupInfo(key)[0].color+
      '" data-id="'+esc(key)+'">'+catArt(key)+'<span>'+esc(title)+'</span><small>'+
      (compact ? size : countText(size))+'</small></button>';
  }
  const rows = overview && !needle && !category;
  const body = keys.map(key => {
    if (!rows) return card(key);
    return '<section>'+card(key)+'<div class="subcats">'+
      childrenOf(key).map(k=>card(k,true)).join("")+"</div></section>";
  }).join("");
  const n = keys.length;
  const heading = needle ? L("匹配的分类","Matching categories") :
    category ? L("下级分类","Subcategories") : L("全部分类","All categories");
  const total = keys.reduce((sum,k)=>sum+childrenOf(k).length,0);
  const stats = !category && !needle ?
    L(n+" 个一级 · "+total+" 个二级", n+" groups · "+total+" subcategories") : String(n);
  const sourceNote = !state.checked && !items.length && !category && !needle
    ? '<div class="catalogHint">'+L("未同步市场，当前仅显示分类","Catalog not synced. Showing categories only.")+
      btn("officialFeed",L("连接 GitHub 市场","Connect GitHub catalog"),"","soft")+'</div>' : "";
  const mode = rows ? "directory" : overview || needle ? "categoryRows" : "shelves";
  $("#categories").innerHTML = trail + sourceNote + (n ?
    '<div class="categoryTitle"><h3>'+heading+'</h3><small>'+stats+'</small></div>'+
    '<div class="'+mode+'">'+body+'</div>' : "");
  return n;
}
function listing() {
  if (!$("#listing")) return;
  const items = marketItems(), bulk = tab==="wizard" || tab==="batchUpdates";
  const list = items.filter(p=>p.paths.some(inCategory) && (!query || matches(p,query)));
  const deep = tab === "categories";
  const groups = deep ? categoryNav(items) : 0;
  if(!deep) $("#categories").innerHTML=tab==="browse"?
    '<div class="ll-nav timeline">'+["first","updated"].map((key,i)=>
      '<button data-do="timeline" data-id="'+key+'" aria-pressed="'+(timeline===key)+'">'+
      (i?L("最近更新","Recently updated"):L("最新上传","New arrivals"))+'</button>').join("")+"</div>"+marketChips(items):"";
  if(tab==="browse"&&sort!=="name"){
    const date=id=>state.dates?.[id]?.[timeline]||"";
    list.sort((a,b)=>date(b.id).localeCompare(date(a.id))||
      (state.dates?.[b.id]?.order||0)-(state.dates?.[a.id]?.order||0));
  }
  if (sort==="name") list.sort((a,b)=>local(a).name.localeCompare(local(b).name,L("zh","en")));
  const selected = bulk ? catalog().filter(p => chosen.has(p.id) && selectable(p)) : [];
  const hidden = selected.filter(p=>!list.includes(p)).length;
  const size = selected.reduce((n,p)=>n+packageSize(p),0);
  const collapsed = new Set(all("#listing details:not([open])").map(d=>d.dataset.path));
  let html = "";
  if (!list.length && groups) {
    $("#listing").replaceChildren();
    return;
  }
  if (!list.length && deep && category && !query.trim()) {
    const canCreate = validPath(category);
    html = '<div class="empty box zeroCategory">'+catArt(category)+
      '<h3>'+esc(catLabel(category))+'</h3><p>'+
      (state.checked ? L("该分类暂无插件","No plugins in this category yet") :
        L("同步市场后可查看这里的插件","Sync the catalog to see available plugins"))+'</p>'+
      (canCreate ? btn("categoryDraft",L("用 AI 开发插件","Create with AI"),"code","primary") : "")+
      (!state.checked ? btn("tab",L("连接市场","Connect catalog"),"","soft","browse") : "")+"</div>";
  } else if (!list.length) {
    const empty = query || category ? L("没有匹配的计算器","No results") : tab==="local" ? L("还没有安装插件","No installed plugins") :
      tab==="updates" || tab==="batchUpdates" ? (state.checked?L("暂无可用更新","Up to date"):L("尚未同步市场","Catalog not synced")) :
      state.checked ? L("市场暂无插件","Catalog empty") : L("选择插件来源","Choose a plugin source");
    html = '<div class="empty box">'+ico("market")+"<h3>"+empty+"</h3>"+
      (tab==="local" && !query ? btn("tab",L("浏览市场","Browse plugins"),"","soft","browse") :
      tab==="updates" && !state.feed ? btn("tab",L("连接市场","Connect catalog"),"","soft","browse") :
      !items.length && !query && !category && tab!=="updates" ?
        (!state.feed ? btn("officialFeed",L("连接 GitHub 市场","Connect GitHub catalog"),"","primary") : btn("refresh",L("重新同步","Sync again"),"","primary"))+
        btn("choose",L("本地安装","Local install"),"","soft") : "")+"</div>";
  } else if (bulk) html = '<div class="box wizardTree">'+tree(list)+'</div>';
  else html = (tab==="categories" ? "<h3>"+esc(catLabel(category) || L("全部","All"))+L("计算器</h3>"," calculators</h3>") : "")+
    '<div class="products '+(state.layout==="grid"?"cards":"")+'">'+list.map(p=>card(p,true)).join("")+"</div>";
  if (bulk && (list.some(selectable)||selected.length)) {
    html += '<div class="row batch"><label>'+check(list,L("全选结果","Select results"))+(list.some(selectable)?L(" 全选"," Select all"):"")+
      L("</label><small>已选 ","</label><small>Selected ")+selected.length+(hidden?L("（含隐藏 ","（hidden ")+hidden+"）":"")+" · "+
      (size/1024).toFixed(1)+" KB</small>"+(selected.length?btn("batch",tab==="wizard"?L("安装所选","Install selected"):L("更新所选","Update selected"),"","primary"):"")+"</div>";
  }
  $("#listing").innerHTML = html;
  all("#listing [data-mixed]").forEach(el=>el.indeterminate=true);
  all("#listing details").forEach(d=>d.open=!collapsed.has(d.dataset.path));
}
function wizard() {
  pop(
    L("安装向导","Setup wizard"),
    L("<p>选择后可以继续调整。已有插件不会被卸载。</p>","<p>Adjust the selection next. Installed plugins will be kept.</p>") +
      [
        L("极简 · 不新增插件","Minimal · No additions"),
        L("标准 · 无文件需求的离线插件","Standard · Offline without files"),
        L("完整 · 所有兼容且未安装的插件","Full · All compatible new plugins"),
        L("自定义 · 保留当前勾选","Custom · Keep checked items"),
      ]
        .map((s, i) => btn("preset", s, "", "nav", i))
        .join(""),
  );
}
function detail(id) {
  const old = installed(id),
    p = local(old || lookup(id)),
    up = updates().find((x) => x.id === id),
    cfg = pref(id);
  pop(
    p.name,
    tile(p) + fileInfo(p,true)+networkNote(p) +
      "<p>" +
      esc(p.description) +
      "</p><small>" +
      esc(p.author) +
      " · " +
      esc(p.license) +
      " · " +
      (old
        ? state.sources[id] === "local"
          ? L("本地导入","Local import")
          : state.sources[id] === "builtin"
            ? L("内置样板","Bundled")
            : L("在线市场","Online catalog")
        : L("待安装","Not installed")) +
      " · v" +
      p.version +
      " · API " + p.api + " · " +
      (packageSize(old||p) / 1024).toFixed(1) +
      " KB<br>" +
      esc(p.paths.map(path=>translatedPath(path)).join(" / ")) +
      "<br>" +
      esc(p.changes) +
      "</small><p>" +
      esc(labelsOf(p).join(" · ")) +
      "</p>" +
      (up ? L("<p>新版本 ","<p>New version ") + up.version + " · " + esc(local(up).changes) + "</p>"+networkNote(up) : "") +
      '<div class="bar">' +
      (old
        ? (cfg.disabled ? "" : btn("open", L("打开","Open"), "", "primary", id)) +
          btn(
            cfg.disabled ? "enable" : "disable",
            cfg.disabled ? L("启用","Enable") : L("禁用","Disable"),
            "",
            "soft",
            id,
          ) +
          btn("remove", L("卸载","Uninstall"), "", "soft", id) +
          (up && !cfg.locked ? btn("update", L("更新","Update"), "", "primary", id) : "") +
          (state.previous[id]
            ? btn(
                "rollback",
                L("回退到 ","Roll back to ") + state.previous[id].pkg.version,
                "",
                "soft",
                id,
              )
            : "")
        : action(p)) +
      (compatible(p) ? btn("export", L("导出包","Export plugin"), "", "soft", id) : "") +
      "</div>" +
      (old
        ? L('<label>自动更新 <select id="policy" data-id="','<label>Auto-update <select id="policy" data-id="') +
          id +
          '">' +
          [L("跟随全局","Global"), L("开启","On"), L("关闭","Off"), L("锁定版本","Pin version")]
            .map(
              (s, i) =>
                '<option value="' +
                i +
                '" ' +
                (i ===
                (cfg.locked ? 3 : cfg.auto == null ? 0 : cfg.auto ? 1 : 2)
                  ? "selected"
                  : "") +
                ">" +
                s +
                "</option>",
            )
            .join("") +
          "</select></label>"
        : ""),
  );
}
async function importFiles(files) {
  try {
    pending = [];
    restoreData = null;
    must(
      files.length &&
        files.length <= 500 &&
        files.reduce((n, f) => n + f.size, 0) < 40000000,
      L("每次最多 500 个文件，合计小于 40 MB","Up to 500 files, under 40 MB"),
    );
    const array = [];
    for (const file of files) {
      must(file.size < 40000000, L("文件过大","File too large"));
      const obj = JSON.parse(await file.text());
      if (obj?.format === "llfolder-1") {
        must(files.length === 1,L("请单独导入收藏夹","Import folders separately"));
        return importGroup(obj);
      }
      if (obj?.format === 1) {
        must(files.length === 1 && Array.isArray(obj.items), L("单独导入备份","Import backups separately"));
        if (obj.folders) obj.folders = folderData(obj.folders);
        restoreData = obj;
        array.push(...obj.items);
      } else array.push(obj);
    }
    pending = packages(array);
    must(pending.every(p=>p.api!==3||p.paths.every(path=>validPath(path))),L("请先同步分类并检查插件路径","Sync categories and check plugin paths"));
    pop(
      L("确认本地导入","Confirm local import"),
      L("<p>本地包不会自动关联在线市场。","<p>Local packages are independent of online updates. ") +
        (restoreData ? L("将合并插件并恢复备份偏好。","Merge plugins and restore preferences.") : "") +
        "</p>" +
        pending
          .map(
            (p) =>
              "<p>" +
              esc(local(p).name)+networkNote(p) +
              " · " +
              (installed(p.id)
                ? L("覆盖 ","Replace ") + installed(p.id).version + " → "
                : "") +
              p.version +
              "</p>",
          )
          .join("") +
        btn("accept", L("确认导入","Import"), "", "primary"),
    );
  } catch (e) {
    pop(L("未导入","Import failed"), "<p>" + esc(localError(e.message)) + "</p>");
  }
}
function accept() {
  for (const p of pending) {
    install(p, "local");
    if (restoreData) {
      const cfg = restoreData.prefs?.[p.id];
      setting(p.id, {
        disabled: !!cfg?.disabled,
        locked: !!cfg?.locked,
        units: Object.fromEntries([...p.inputs,...p.outputs].filter(f=>f.units)
          .map(f=>[f.id,unitChoice(f,cfg?.units?.[f.id]).unit])),
        auto: typeof cfg?.auto === "boolean" ? cfg.auto : null,
      });
    }
  }
  if (restoreData) {
    state.stars = Array.isArray(restoreData.stars)
      ? restoreData.stars.filter(
          (id) => typeof id === "string" && installed(id),
        )
      : [];
    if (restoreData.folders) state.folders = restoreData.folders;
    state.theme = restoreData.theme;
    if(["en","zh","system"].includes(restoreData.language)) state.language=restoreData.language;
    applyLanguage();
    state.layout = restoreData.layout === "grid" ? "grid" : "list";
    theme();
  }
  save();
  prune(t => usable(t.pkg.id));
  toast(L("已导入 ","Imported ") + pending.length + L(" 个插件"," plugins"));
  switchTab("local");
}
function switchTab(k) {
  dialog.close();
  categoryScroll.clear();
  tab = k;
  query = "";
  category = "";
  chosen.clear();
  go("market");
}
