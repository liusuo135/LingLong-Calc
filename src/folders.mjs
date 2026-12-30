const folderBy = (key) => state.folders.find((f) => f.key === key);
const children = (key) => state.folders.filter((f) => f.parent === key);
const descendants = (f) => [f, ...children(f.key).flatMap(descendants)];
const newKey = () =>
  crypto.randomUUID?.() ||
  [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
let draft;
function storeFolders(msg) {
  dialog.close();
  sidebar();
  save();
  if (msg) toast(msg);
}
function editGroup(f, parent = "", favoriteId = "") {
  draft = f ? { ...f } : { key: newKey(), parent, name: "" };
  draft.favoriteId = favoriteId;
  pop(
    f ? L("重命名收藏夹", "Rename folder") : L("新建收藏夹", "New folder"),
    L(
      '<input id="folderName" aria-label="收藏夹名称" maxlength="40" placeholder="例如：常用计算" value="',
      '<input id="folderName" aria-label="Folder name" maxlength="40" placeholder="e.g. Daily tools" value="',
    ) +
      esc(draft.name) +
      '"><div class="bar">' +
      btn("saveFolder", L("保存", "Save"), "", "primary") +
      btn("close", L("取消", "Cancel"), "", "soft") +
      "</div>",
  );
  $("#folderName").select();
}
function saveFolder() {
  const field = $("#folderName");
  const name = field.value.trim();
  const duplicate = children(draft.parent).some((f) => f.key !== draft.key && f.name === name);
  if (!name || duplicate) {
    field.setCustomValidity(
      duplicate ? L("同级名称重复", "Duplicate folder name") : L("请输入名称", "Enter a name"),
    );
    field.reportValidity();
    return;
  }
  const existing = folderBy(draft.key);
  if (existing) existing.name = name;
  else {
    if (state.folders.length >= 500)
      return pop(L("无法保存", "Save failed"), L("收藏夹已满", "Folder limit reached"));
    state.folders.push({ key:draft.key, parent:draft.parent, name });
  }
  state.sections.favorites = true;
  if (draft.parent) state.sections["group:" + draft.parent] = true;
  if (draft.favoriteId) {
    state.favorites.push({folder:draft.key,id:draft.favoriteId});
    state.sections["group:"+draft.key] = true;
  }
  storeFolders(L("收藏夹已保存", "Folder saved"));
}
function groupMenu(f) {
  const peers = children(f.parent),
    i = peers.indexOf(f);
  pop(
    f.name,
    btn("editGroup", L("重命名", "Rename"), "settings", "nav", f.key) +
      btn("child", L("新建子文件夹", "New subfolder"), "folder", "nav", f.key) +
      (i > 0 ? btn("up", L("上移", "Move up"), "up", "nav", f.key) : "") +
      (i < peers.length - 1 ? btn("down", L("下移", "Move down"), "down", "nav", f.key) : "") +
      btn("removeGroup", L("删除收藏夹", "Delete folder"), "", "nav danger", f.key),
  );
}
function moveGroup(f, step) {
  const rows = state.folders,
    peers = children(f.parent);
  const other = peers[peers.indexOf(f) + step];
  if (!other) return;
  const i = rows.indexOf(f),
    j = rows.indexOf(other);
  [rows[i], rows[j]] = [other, f];
  state.folders = children("").flatMap(descendants);
  storeFolders();
}
function deleteGroup(f) {
  const removed = new Set(descendants(f));
  for (const row of removed) delete state.sections["group:" + row.key];
  state.favorites = state.favorites.filter(item => !removed.has(folderBy(item.folder)));
  state.folders = state.folders.filter((row) => !removed.has(row));
  storeFolders();
}
function section(key, name, inner, extra = "", folder = false, collapsed = false, artwork = "") {
  const open = Object.hasOwn(state.sections, key) ? state.sections[key] : !collapsed;
  return (
    '<details data-initial="' +
    open +
    '" data-section="' +
    esc(key) +
    '" ' +
    (open ? "open" : "") +
    "><summary>" +
    ico("more") +
    (artwork || (folder ? ico("folder") + ico("folderOpen") : "")) +
    "<span>" +
    esc(name) +
    "</span>" +
    extra +
    "</summary><div>" +
    inner +
    "</div></details>"
  );
}
function renderFolders(parent = "") {
  return children(parent)
    .map((f) =>
      section(
        "group:" + f.key,
        f.name,
        renderFolders(f.key) + favoriteRows(f.key) || L("<small>空收藏夹</small>", "<small>Empty folder</small>"),
        iconBtn("groupMenu", "dots", L("管理 ", "Manage ") + f.name, f.key),
        true,
        true,
      ),
    )
    .join("");
}
function installedTree(items) {
  const count = items.length;
  const limit = state.grouping === "auto"
    ? (count <= 10 ? 0 : count <= 50 ? 1 : count <= 150 ? 2 : 3)
    : Number(state.grouping);
  function branch(rows, level) {
    const groups = new Map();
    let html = "";
    for (const p of rows) {
      const path = directory?.allNodes.get(p.category)?.line || p.categoryPath;
      const node = level < limit && path?.[level];
      if (!node) {
        html += btn("openPackage", pluginName(p), "calc", "nav", p.id);
        continue;
      }
      if (!groups.has(node.id)) groups.set(node.id, { node, members: [] });
      groups.get(node.id).members.push(p);
    }
    for (const { node, members } of groups.values())
      html += section("cat:" + node.id, labelOf(node), branch(members, level + 1),
        "<small>" + members.length + "</small>", true, true, node.d ? art(node) : "");
    return html;
  }
  return branch(items, 0);
}
function sidebar() {
  const enabled = [...installed.values()].filter(p => !p.disabled);
  const scroll = $("#sideScroll")?.scrollTop || 0;
  const nav = (a, n, i) => btn(a, n, i, "nav " + (route === a ? "on" : ""));
  $("aside").innerHTML =
    '<div class="brand"><div class="logo">' +
    "<i></i>".repeat(9) +
    "</div>LingLong Calc" +
    iconBtn("toggle", "close", L("关闭侧栏", "Close sidebar"), "", "phoneClose") +
    '</div><button class="search" data-do="search">' +
    ico("search") +
    L("搜索计算器<kbd>", "Search<kbd>") +
    (navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K") +
    "</kbd></button>" +
    nav("home", L("基础计算器", "Calculator"), "calc") +
    '<div id="sideScroll">' +
    section(
      "favorites",
      L("我的收藏", "Favorites"),
      renderFolders() + favoriteRows("") || L("<small>新建收藏夹</small>", "<small>Create a folder</small>"),
      iconBtn("newGroup", "plus", L("新建收藏夹", "New folder")),
    ) +
    section(
      "installed",
      L("已安装", "Installed"),
      installedTree(enabled) ||
      (installed.size ? L("<small>暂无已启用插件</small>", "<small>No enabled plugins</small>")
        : L("<small>还没有安装插件</small>", "<small>No installed plugins</small>")),
      "<small>"+enabled.length+"</small>",
    ) +
    '</div><div class="foot">' +
    nav("market", L("插件市场", "Marketplace"), "market") +
    btn("choose", L("本地导入", "Local import"), "fileImport", "nav", "", true) +
    '<div class="row">' +
    nav("settings", L("设置", "Settings"), "settings") +
    themeControls() +
    "</div></div>";
  $("#sideScroll").scrollTop = scroll;
  theme();
}
$("aside").addEventListener(
  "toggle",
  (e) => {
    if (!e.target.isConnected || !e.target.dataset.section) return;
    if ((state.sections[e.target.dataset.section] ?? e.target.dataset.initial === "true") === e.target.open)
      return;
    state.sections[e.target.dataset.section] = e.target.open;
    save();
  },
  true,
);

function favoriteButton(id) {
  const marked = state.favorites.some(f => f.id === id);
  return btn("favorite", marked ? L("管理收藏","Manage favorites") : L("添加到收藏","Add to favorites"),
    "folder","nav",id);
}
function favoriteRows(key) {
  return state.favorites.filter(f => f.folder === key).map(({id}) => {
    const p = installed.get(id);
    return '<div class="row">'+btn("openPackage",p ? pluginName(p) : id,"calc","nav grow",id,!p || p.disabled)+
      iconBtn("favorite","dots",L("管理收藏","Manage favorites"),id)+'</div>';
  }).join("");
}
function editFavorites(id) {
  function option(key,name) {
    const checked = state.favorites.some(f => f.id === id && f.folder === key);
    return '<label class="prefRow">'+esc(name)+'<input type="checkbox" data-favorite="'+esc(key)+'"'+
      (checked ? " checked" : "")+'></label>';
  }
  function list(parent="",path="") {
    return children(parent).map(f => option(f.key,path+f.name)+list(f.key,path+f.name+" › ")).join("");
  }
  pop(L("收藏位置","Save to favorites"),option("",L("我的收藏","Favorites"))+list()+
    btn("favoriteNew",L("新建收藏夹并收藏","Save to a new folder"),"plus","nav",id)+
    '<div class="bar">'+btn("saveFavorites",L("保存","Save"),"","primary",id)+
    btn("close",L("取消","Cancel"),"","soft")+'</div>');
}
function saveFavorites(id) {
  state.favorites = state.favorites.filter(f => f.id !== id);
  for (const box of all("dialog [data-favorite]:checked")) {
    const folder = box.dataset.favorite;
    state.favorites.push({folder,id});
    for (let f = folderBy(folder); f; f = folderBy(f.parent)) state.sections["group:"+f.key] = true;
  }
  state.sections.favorites = true;
  storeFolders(L("收藏已更新","Favorites updated"));
}
