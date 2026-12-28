let tab = "browse",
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
    p.name,
    ...p.paths,
    ...p.tags,
    ...labelsOf(p),
  ]
    .join(" ")
    .toLowerCase()
    .includes(q.trim().toLowerCase());
}
function result(p, local) {
  return (
    '<div class="line">' +
    tile(p) +
    '<div class="spacer">' +
    esc(p.name) +
    "<br><small>" +
    esc(p.paths[0]) +
    "</small></div>" +
    (local && openTabs(p.id).length ? iconBtn("newInstance","plus","新开独立标签",p.id) : "") +
    btn(
      local && !pref(p.id).disabled ? "open" : "detail",
      local ? (pref(p.id).disabled ? "已禁用" : "打开") : "查看",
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
      ? "<h3>已安装</h3>" + a.map((p) => result(p, true)).join("")
      : "") +
      (b.length
        ? "<h3>插件市场</h3>" + b.map((p) => result(p, false)).join("")
        : "") || "<p>没有找到匹配的插件</p>";
}
function selectable(p) {
  if (p.api !== 1) return false;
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
  if (!installed(id) && p.api !== 1) return '<small>不兼容 · API ' + p.api + '</small>';
  if (!installed(id)) return btn("install", "获取", "", "primary", id);
  const cfg = pref(id);
  const candidate = lookup(id);
  const open = cfg.disabled ? btn("enable", "启用", "", "soft", id)
    : btn("open", "打开", "", "primary", id);
  return open + (cfg.locked ? '<small class="locked">已锁定</small>'
    : newer(candidate) ? btn("update", "更新", "", "soft", id) : "");
}
function card(p, flat) {
  const id = p.id, old = installed(id);
  const v = old && newer(lookup(id))
    ? old.version + " → " + lookup(id).version : "v" + (old || p).version;
  const more = old ? iconBtn("detail", "dots", "管理插件", id)
    : btn("detail", "详情", "", "soft", id);
  const summary = p.tags.slice(0,3).join(" · ") || p.description;
  const desc = tab === "local" || tab === "updates" ? v + " · " + summary : summary;
  if (flat) return '<article><button class="product" data-do="detail" data-id="'+esc(id)+'">'+
    tile(p)+'<span class="productText"><strong>'+esc(p.name)+'</strong><small>'+esc(desc)+
    '</small></span></button><div class="productActions">'+action(p)+'</div></article>';
  return '<div class="line tree-item">' +
        check([p], p.name) +
        btn("detail", p.name, p.icon, "", id) +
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
      ico("more") + ico("folder") + check(arr, name) +
      " " +
      esc(name) +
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
  pop("市场工具", (catalog().length ? btn("wizard","安装向导","tree","nav") : "") +
    btn("choose","本地安装与导入","up","nav") + btn("source","市场来源","settings","nav") +
    (state.feed ? btn("refresh","检查更新","recent","nav") : "") +
    btn("sortBy",sort==="name"?"恢复默认排序":"按名称排序","down","nav") +
    (state.checked ? "<small>上次同步 "+new Date(state.checked).toLocaleString()+"</small>" : ""));
}
function market() {
  const bulk = tab === "wizard" || tab === "batchUpdates";
  head("插件市场",iconBtn("marketMenu","dots","市场工具"));
  const tabs = {browse:"探索",categories:"分类",local:"已安装",updates:"更新"};
  const count = updates().length;
  page.innerHTML = '<div class="wrap shop">' +
    (bulk ? '<div class="row">'+btn("tab","返回","","soft",tab==="wizard"?"browse":"updates")+
      '<h3>'+(tab==="wizard"?"安装向导":"批量更新")+'</h3>'+
      (tab==="wizard"?btn("wizard","方案","","soft"):"<span></span>")+"</div>" :
      '<nav class="shopTabs">'+Object.entries(tabs).map(([k,n])=>
        btn("tab",n+(k==="updates" && count?" "+count:""),"","tab"+(tab===k?" active":""),k)).join("")+"</nav>") +
    '<div class="tools"><label>'+ico("search")+'<input type="search" id="filter" aria-label="筛选插件" placeholder="搜索计算器、分类或功能" value="'+esc(query)+'"></label>'+
    (!bulk ? ["list","grid"].map(k=>iconBtn("layout",k,k==="grid"?"网格":"列表",k,
      (state.layout==="grid"?"grid":"list")===k?"view on":"view")).join("") : "")+"</div>"+
    (tab==="updates" ? '<div class="bar">'+
      (state.feed?btn("refresh","检查更新","","soft"):"")+
      (updates().some(p=>!pref(p.id).locked)?btn("tab","多选","","soft","batchUpdates")+btn("all","全部更新","","primary"):"")+"</div>" : "")+
    '<div id="categories"></div><div id="listing"></div></div>';
  listing();
}
function categoryNav(items) {
  if (!items.length || (tab!=="categories" && tab!=="browse")) return "";
  const deep = tab==="categories";
  const prefix = deep && category ? category+"/" : "";
  const map = new Map();
  for (const p of items) for (const path of p.paths) {
    if (!path.startsWith(prefix)) continue;
    const name = path.slice(prefix.length).split("/")[0];
    if (!map.has(name)) map.set(name,new Set());
    map.get(name).add(p.id);
  }
  const crumbs = category ? category.split("/") : [];
  const trail = deep && category ? '<div class="crumbs">'+btn("category","全部分类")+
    crumbs.map((n,i)=>ico("more")+btn("category",n,"","",crumbs.slice(0,i+1).join("/"))).join("")+"</div>" : "";
  const buttons = [...map].map(([name,ids])=>{
    const key = prefix+name;
    return '<button data-do="category" data-id="'+esc(key)+'" aria-pressed="'+(category===key)+'">'+
      (deep?ico("folder"):"")+'<span>'+esc(name)+'</span>'+(deep?"<small>"+ids.size+" 项</small>":"")+"</button>";
  }).join("");
  return trail + (buttons ? '<div class="'+(deep?"shelves":"chips")+'">'+
    (deep?"":btn("category","全部","",!category?"on":""))+buttons+"</div>" : "");
}
function listing() {
  if (!$("#listing")) return;
  const items = marketItems(), bulk = tab==="wizard" || tab==="batchUpdates";
  const list = items.filter(p=>matches(p,query) && p.paths.some(inCategory));
  $("#categories").innerHTML = categoryNav(items);
  if (sort==="name") list.sort((a,b)=>a.name.localeCompare(b.name,"zh"));
  const selected = catalog().filter(p => chosen.has(p.id) && selectable(p));
  const hidden = selected.filter(p=>!list.includes(p)).length;
  const size = selected.reduce((n,p)=>n+packageSize(p),0);
  const collapsed = new Set(all("#listing details:not([open])").map(d=>d.dataset.path));
  let html = "";
  if (!list.length) {
    const empty = query || category ? "没有匹配的计算器" : tab==="local" ? "还没有安装插件" :
      tab==="updates" || tab==="batchUpdates" ? (state.checked?"暂无可用更新":"尚未同步市场") :
      state.checked ? "市场暂无插件" : "选择插件来源";
    html = '<div class="empty box">'+ico("market")+"<h3>"+empty+"</h3>"+
      (tab==="local" && !query ? btn("tab","浏览市场","","soft","browse") :
      tab==="updates" && !state.feed ? btn("tab","连接市场","","soft","browse") :
      !items.length && !query && !category && tab!=="updates" ?
        (!state.feed ? btn("officialFeed","连接 GitHub 市场","","primary") +
        (siteFeed()?btn("siteFeed","连接本站市场","","soft"):"") : btn("refresh","重新同步","","primary"))+
        btn("choose","本地安装","","soft") : "")+"</div>";
  } else if (bulk) html = '<div class="box wizardTree">'+tree(list)+'</div>';
  else html = (tab==="categories" ? "<h3>"+esc(category.split("/").pop() || "全部")+"计算器</h3>" : "")+
    '<div class="products '+(state.layout==="grid"?"cards":"")+'">'+list.map(p=>card(p,true)).join("")+"</div>";
  if (bulk && (list.some(selectable)||selected.length)) {
    html += '<div class="row batch"><label>'+check(list,"全选结果")+(list.some(selectable)?" 全选":"")+
      "</label><small>已选 "+selected.length+(hidden?"（含隐藏 "+hidden+"）":"")+" · "+
      (size/1024).toFixed(1)+" KB</small>"+(selected.length?btn("batch",tab==="wizard"?"安装所选":"更新所选","","primary"):"")+"</div>";
  }
  $("#listing").innerHTML = html;
  all("#listing [data-mixed]").forEach(el=>el.indeterminate=true);
  all("#listing details").forEach(d=>d.open=!collapsed.has(d.dataset.path));
}
function wizard() {
  pop(
    "安装向导",
    "<p>选择后可以继续调整。已有插件不会被卸载。</p>" +
      [
        "极简 · 不新增插件",
        "标准 · 目录中可用的百分比与勾股定理",
        "完整 · 所有兼容且未安装的插件",
        "自定义 · 保留当前勾选",
      ]
        .map((s, i) => btn("preset", s, "", "nav", i))
        .join(""),
  );
}
function detail(id) {
  const old = installed(id),
    p = old || lookup(id),
    up = updates().find((x) => x.id === id),
    cfg = pref(id);
  pop(
    p.name,
    tile(p) +
      "<p>" +
      esc(p.description) +
      "</p><small>" +
      esc(p.author) +
      " · " +
      esc(p.license) +
      " · " +
      (old
        ? state.sources[id] === "local"
          ? "本地导入"
          : state.sources[id] === "builtin"
            ? "内置样板"
            : "在线市场"
        : "待安装") +
      " · v" +
      p.version +
      " · API " + p.api + " · " +
      (packageSize(p) / 1024).toFixed(1) +
      " KB<br>" +
      esc(p.paths.join(" / ")) +
      "<br>" +
      esc(p.changes) +
      "</small><p>" +
      esc(labelsOf(p).join(" · ")) +
      "</p>" +
      (up ? "<p>新版本 " + up.version + " · " + esc(up.changes) + "</p>" : "") +
      '<div class="bar">' +
      (old
        ? (cfg.disabled ? "" : btn("open", "打开", "", "primary", id)) +
          btn(
            cfg.disabled ? "enable" : "disable",
            cfg.disabled ? "启用" : "禁用",
            "",
            "soft",
            id,
          ) +
          btn("remove", "卸载", "", "soft", id) +
          (up && !cfg.locked ? btn("update", "更新", "", "primary", id) : "") +
          (state.previous[id]
            ? btn(
                "rollback",
                "回退到 " + state.previous[id].pkg.version,
                "",
                "soft",
                id,
              )
            : "")
        : action(p)) +
      (p.api === 1 ? btn("export", "导出包", "", "soft", id) : "") +
      "</div>" +
      (old
        ? '<label>自动更新 <select id="policy" data-id="' +
          id +
          '">' +
          ["跟随全局", "开启", "关闭", "锁定版本"]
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
      "每次最多 500 个文件，合计小于 40 MB",
    );
    const array = [];
    for (const file of files) {
      must(file.size < 40000000, "文件过大");
      const obj = JSON.parse(await file.text());
      if (obj?.format === "llfolder-1") {
        must(files.length === 1,"请单独导入收藏夹");
        return importGroup(obj);
      }
      if (obj?.format === 1) {
        must(files.length === 1 && Array.isArray(obj.items), "单独导入备份");
        if (obj.folders) obj.folders = folderData(obj.folders);
        restoreData = obj;
        array.push(...obj.items);
      } else array.push(obj);
    }
    pending = packages(array);
    pop(
      "确认本地导入",
      "<p>本地包不会自动关联在线市场。" +
        (restoreData ? "将合并插件并恢复备份偏好。" : "") +
        "</p>" +
        pending
          .map(
            (p) =>
              "<p>" +
              esc(p.name) +
              " · " +
              (installed(p.id)
                ? "覆盖 " + installed(p.id).version + " → "
                : "") +
              p.version +
              "</p>",
          )
          .join("") +
        btn("accept", "确认导入", "", "primary"),
    );
  } catch (e) {
    pop("未导入", "<p>" + esc(e.message) + "</p>");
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
    state.layout = restoreData.layout === "grid" ? "grid" : "list";
    theme();
  }
  save();
  prune(t => usable(t.pkg.id));
  toast("已导入 " + pending.length + " 个插件");
  switchTab("local");
}
function switchTab(k) {
  dialog.close();
  tab = k;
  query = "";
  category = "";
  chosen.clear();
  go("market");
}
