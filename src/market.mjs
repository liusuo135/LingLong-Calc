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
  return tab === "updates" ? newer(p) && !pref(p.id).locked : !installed(p.id);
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
  if (!installed(id)) return btn("install", "安装", "", "primary", id);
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
  return flat
    ? '<article class="box"><div class="row">' +
        tile(p) +
        check([p], p.name) +
        "</div><div><h3>" +
        esc(p.name) +
        "</h3><small>" +
        esc(p.paths.find(inCategory) || p.paths[0]) +
        " · " +
        v +
        "</small></div><p>" +
        esc(p.description) +
        '</p><div class="row">' +
        more +
        action(p) +
        "</div></article>"
    : '<div class="line tree-item">' +
        check([p], p.name) +
        btn("detail", p.name, p.icon, "", id) +
        '<span class="spacer"></span>' +
        action(p) +
        (old ? more : "") +
        "</div>";
}
function tree(list, depth = 0, side = false, prefix = "") {
  const groups = new Map(),
    leaves = [];
  for (const p of list)
    for (const path of p.paths) {
      if (!side && !inCategory(path)) continue;
      if (!(path + "/").startsWith(prefix)) continue;
      const k = path.split("/")[depth];
      if (!k) {
        if (!leaves.includes(p)) leaves.push(p);
        continue;
      }
      if (!groups.has(k)) groups.set(k, new Set());
      groups.get(k).add(p);
    }
  let html = leaves
    .map((p) =>
      side
        ? btn(
            "open",
            p.name,
            p.icon,
            "nav " + (active?.id === p.id ? "on" : ""),
            p.id,
          )
        : card(p, false),
    )
    .join("");
  for (const [name, set] of groups) {
    const arr = [...set];
    html +=
      '<details open data-path="' + esc(prefix + name) + '"><summary>' +
      (side ? "" : check(arr, name)) +
      " " +
      esc(name) +
      " · " +
      arr.length +
      "</summary><div>" +
      tree(arr, depth + 1, side, prefix + name + "/") +
      "</div></details>";
  }
  return html;
}
function marketItems() {
  if (tab === "local") return Object.values(state.installed);
  if (tab === "updates") return updates();
  return catalog();
}
function inCategory(path) {
  return !category || path === category || path.startsWith(category + "/");
}
// Count each plugin once per branch, even when several paths share an ancestor.
function categoryRows(items) {
  const groups = new Map([["", new Set()]]);
  for (const p of items) {
    groups.get("").add(p.id);
    for (const path of p.paths) {
      let key = "";
      for (const part of path.split("/")) {
        key = key ? key + "/" + part : part;
        if (!groups.has(key)) groups.set(key, new Set());
        groups.get(key).add(p.id);
      }
    }
  }
  if (!groups.has(category)) category = "";
  if (groups.size === 1) return "";
  const parts = category ? category.split("/") : [];
  let html = "";
  for (let depth = 0; depth <= parts.length; depth++) {
    const parent = parts.slice(0, depth).join("/");
    const prefix = parent ? parent + "/" : "";
    const children = [...groups.keys()].filter((key) =>
      key.startsWith(prefix) && key.length > prefix.length &&
      !key.slice(prefix.length).includes("/"));
    if (!children.length) break;
    html += '<div class="category-row" role="group" aria-label="第' +
      (depth + 1) + '级分类">' + [parent, ...children].map((key) => {
        const selected = key === parent ? category === parent : category === key || category.startsWith(key + "/");
        const label = key === parent ? (depth ? "全部" : "全部分类") : key.slice(prefix.length);
        return '<button data-do="category" aria-pressed="' + selected +
          '" data-id="' + esc(key) + '">' + esc(label) +
          '<small>' + groups.get(key).size + '</small></button>';
      }).join("") + "</div>";
  }
  return html;
}
function market() {
  head("插件中心", iconBtn("search", "search", "全局搜索"));
  const tabs = {
    browse: "插件市场",
    local: "已安装",
    updates: "可更新 " + updates().length,
    import: "本地安装",
  };
  page.innerHTML =
    '<div class="wrap"><div class="bar">' +
    Object.entries(tabs)
      .map(([k, v]) =>
        btn("tab", v, "", "tab " + (k === tab ? "active" : ""), k),
      )
      .join("") +
    "</div>" +
    (tab === "import"
      ? '<div class="empty box">' +
        ico("cube") +
        "<h2>导入本地插件</h2><p>拖入 .llcalc 插件、.llfolder 收藏夹或 JSON 备份文件，校验后确认安装。</p>" +
        btn("choose", "选择文件", "plus", "primary") +
        "</div>"
      : '<div class="bar"><input id="filter" placeholder="搜索名称、分类或功能" aria-label="筛选插件" value="' +
        esc(query) +
        '"><select id="sort" aria-label="排序"><option value="default">默认排序</option><option value="name" ' +
        (sort === "name" ? "selected" : "") +
        ">按名称</option></select>" +
        ["grid", "tree"]
          .map((k) =>
            iconBtn(
              "layout",
              k,
              k === "grid" ? "平铺" : "树状",
              k,
              state.layout === k ? "on" : "",
            ),
          )
          .join("") +
        '</div><div class="bar"><small class="spacer">' +
        (state.checked
          ? "最近同步 " + new Date(state.checked).toLocaleString()
          : state.feed ? "目录尚未同步" : "尚未连接市场") +
        "</small>" +
        (state.feed ? btn("refresh", "检查更新", "", "soft")
          : btn("settings", "设置市场", "", "soft")) +
        (updates().some(p => !pref(p.id).locked) && tab !== "updates"
          ? btn("all", "全部更新", "", "soft") : "") +
        (tab === "browse" && catalog().length ? btn("wizard", "安装向导", "", "soft") : "") +
        '</div><div id="categories"></div><div id="listing"></div>') +
    "</div>";
  listing();
}
function listing() {
  if (!$("#listing")) return;
  const items = marketItems();
  $("#categories").innerHTML = categoryRows(items);
  let list = items.filter((p) => matches(p, query) && p.paths.some(inCategory));
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "zh"));
  const grid = state.layout === "grid";
  const selected = catalog().filter((p) => chosen.has(p.id) && selectable(p));
  const size = selected.reduce((n, p) => n + packageSize(p), 0),
    hidden = selected.filter((p) => !list.includes(p)).length;
  const expanded = new Map(
    all("#listing details").map((d) => [
      d.dataset.path,
      d.open,
    ]),
  );
  $("#listing").innerHTML =
    (list.length
      ? grid
        ? '<div class="grid">' +
          list.map((p) => card(p, true)).join("") +
          "</div>"
        : '<div class="box">' + tree(list) + "</div>"
      : '<div class="empty"><p>' +
        (category || query
          ? "没有匹配的插件"
          : tab === "updates"
            ? "当前目录暂无更新"
            : tab === "browse" ? (state.checked ? "市场暂无插件" :
              "连接市场获取插件目录，或从本地安装 .llcalc 文件。") : "还没有安装插件") +
        "</p>" +
        (tab === "browse" && !items.length ?
          ((!state.feed ? btn("officialFeed", "连接 GitHub 市场", "", "primary") : "") +
           (!state.feed && siteFeed() ? btn("siteFeed", "连接本站市场", "", "primary") : "") +
           btn("tab", "本地安装", "", "soft", "import")) : "") +
        (tab === "local"
          ? btn("tab", "浏览插件市场", "", "primary", "browse")
          : "") +
        "</div>") +
    (tab === "local" ||
    (!list.some(selectable) && !selected.length && tab !== "updates")
      ? ""
      : '<div class="row batch"><label>' +
        check(list, "全选结果") +
        " " +
        (list.some(selectable) ? "全选结果" : "") +
        "</label><small>已选 " +
        selected.length +
        (hidden ? "（含隐藏 " + hidden + "）" : "") +
        " · " +
        (size / 1024).toFixed(1) +
        " KB</small>" +
        (tab === "updates" && updates().some(p => !pref(p.id).locked) ? btn("all", "全部更新", "", "soft") : "") +
        (selected.length
          ? btn(
              "batch",
              tab === "updates" ? "更新所选" : "安装所选",
              "",
              "primary",
            )
          : "") +
        "</div>");
  all("[data-mixed]").forEach((el) => (el.indeterminate = true));
  all("#listing details").forEach((d) => {
    if (expanded.get(d.dataset.path) === false)
      d.open = false;
  });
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
function settings(note = "") {
  pop(
    "设置",
    "<p>LingLong Calc · v0.1.4<br>小小计算器，计算万物。</p><h3>外观</h3>" +
      themeControls() + '<h3>工作区</h3><label>已安装分类 <select id="grouping">' +
      ["自动","平铺","一级","二级"].map((n,i) => {
        const k = ["auto","0","1","2"][i];
        return '<option value="'+k+'" '+(state.grouping===k?"selected":"")+'>'+n+"</option>";
      }).join("") + '</select></label><p><label><input type="checkbox" id="resume" ' +
      (state.resume?"checked":"") + '> 恢复上次的插件标签与输入</label><br><small>仅保存在本机，不随备份导出。与启动收藏夹二选一。</small></p>' +
      pwaInfo() + "<h3>插件市场</h3><small>" +
      esc(note || "填写可信的 HTTPS 目录地址，保存后立即同步。留空关闭联网市场。") +
      '</small><input id="feed" aria-label="市场地址" placeholder="https://…/index.json" value="' +
      esc(state.feed) +
      '"><p><label><input type="checkbox" id="daily" ' +
      (state.daily ? "checked" : "") +
      '> 打开时检查更新（每天一次）</label><br><label><input type="checkbox" id="auto" ' +
      (state.auto ? "checked" : "") +
      '> 自动安装同源更新</label></p><div class="bar">' +
      btn("saveSettings", "保存设置", "", "primary") +
      '</div><h3>本地数据</h3><p>安装和导入的插件保存在当前浏览器的 IndexedDB，清理网站数据可能丢失。建议另存到硬盘。备份和便携版包含插件、收藏及显示偏好，不含历史或市场地址。便携版不依赖浏览器存储，关闭前请重新导出以保留变更。</p><div class="bar">' +
      btn("backup", "导出备份", "", "soft") +
      btn("choose", "导入文件", "", "soft") +
      btn("folder", "插件文件夹", "", "soft") +
      btn("portable", "导出便携版 HTML", "", "soft") +
      '</div><small>Designed by 玲珑工坊 · <button data-do="license">GPL-3.0-only · 商业授权</button></small>',
  );
  theme();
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
    state.layout = restoreData.layout === "tree" ? "tree" : "grid";
    theme();
  }
  save();
  prune(t => usable(t.pkg.id));
  toast("已导入 " + pending.length + " 个插件");
  switchTab("local");
}
function switchTab(k) {
  tab = k;
  query = "";
  category = "";
  chosen.clear();
  go("market");
}
