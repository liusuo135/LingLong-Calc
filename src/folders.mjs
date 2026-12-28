const folderBy = key => state.folders.find(f => f.key === key);
const children = key => state.folders.filter(f => f.parent === key);
const descendants = f => [f, ...children(f.key).flatMap(descendants)];
const groupIds = f => [...new Set(descendants(f).flatMap(x => x.ids))];
const newKey = () => crypto.randomUUID?.() ||
  [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2,"0")).join("");
function folderData(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw Error("收藏夹格式不正确");
  const result = [], seen = new Map();
  for (const row of rows) {
    const depth = row.parent ? seen.get(row.parent) + 1 : 1;
    must(depth <= 5 && typeof row.key === "string" && /^[a-z0-9-]{1,50}$/.test(row.key) &&
      !seen.has(row.key) && typeof row.name === "string" && row.name.trim() &&
      row.name.length <= 40 && Array.isArray(row.ids) && row.ids.length <= 500 &&
      row.ids.every(id => typeof id === "string" && /^[a-z][a-z0-9.-]{1,60}$/.test(id)),
      "收藏夹无效或层级超过五层");
    seen.set(row.key, depth);
    result.push({key:row.key,parent:row.parent || "",name:row.name,ids:[...new Set(row.ids)]});
  }
  return result;
}
function importGroup(data) {
  const rows = folderData(data.folders);
  const keys = new Map(rows.map(f => [f.key,newKey()]));
  must(rows.length && state.folders.length + rows.length <= 500);
  pendingFolders = rows.map(f => ({...f,key:keys.get(f.key),parent:keys.get(f.parent)||""}));
  pop("导入收藏夹", "<p>" + esc(rows[0].name) + " · 共 " + rows.length +
    " 个文件夹。仅导入名称和插件引用。</p>" + btn("confirmFolders","确认导入","","primary"));
}
let pendingFolders = [], draft;
function storeFolders(msg) {
  dialog.close();
  sidebar();
  save();
  if (msg) toast(msg);
}
function editGroup(f, parent = "", add = "") {
  draft = f ? {...f,ids:[...f.ids]} : {key:newKey(),parent,name:"",ids:[]};
  if (add && !draft.ids.includes(add)) draft.ids.push(add);
  pop(f ? "管理收藏夹" : "新建收藏夹",
    '<input id="folderName" aria-label="收藏夹名称" maxlength="40" placeholder="例如：亚马逊运营" value="' +
    esc(draft.name) + '"><div id="members"></div><div class="bar">' +
    btn("saveFolder","保存","","primary") + btn("cancelFolder","取消","","soft") + "</div>");
  members();
  $("#folderName").focus();
}
function members() {
  const ids = [...new Set([...draft.ids, ...Object.keys(state.installed)])];
  $("#members").innerHTML = "<h3>选择计算器</h3>" + (ids.map(id => {
    const i = draft.ids.indexOf(id);
    return '<div class="row"><label class="grow"><input type="checkbox" data-member="' +
      esc(id) + '" ' + (i >= 0 ? "checked" : "") + "> " + esc(installed(id)?.name || id) +
      "</label>" + (i > 0 ? iconBtn("up","up","上移",id) : "") +
      (i >= 0 && i < draft.ids.length-1 ? iconBtn("down","down","下移",id) : "") + "</div>";
  }).join("") || "<p>安装插件后即可添加计算器。</p>");
}
function groupMenu(f) {
  pop(f.name,btn("openGroup","全部打开","play","nav",f.key) +
    btn("freshGroup","全部以新标签页打开","plus","nav",f.key) +
    btn("editGroup","编辑名称、成员与排序","settings","nav",f.key) +
    btn("child","新建子文件夹","folder","nav",f.key) +
    btn("startup",state.startFolder === f.key ? "取消启动时打开" : "启动时打开","star","nav",f.key) +
    btn("exportGroup","导出收藏夹","","nav",f.key) +
    btn("removeGroup","删除收藏夹","","nav danger",f.key));
}
function openGroup(f, fresh, skip = false) {
  const ids = groupIds(f);
  const blocked = ids.filter(id => !usable(id));
  if (!skip && blocked.length) {
    const fixable = blocked.some(id => installed(id) || lookup(id)?.api === 1);
    pop("部分计算器不可用", "<p>" + blocked.map(id =>
      esc(installed(id)?.name || lookup(id)?.name || id) +
      (installed(id) ? " · 已禁用" : lookup(id)?.api === 1 ? " · 未安装" : " · 请先同步市场或本地导入")
    ).join("<br>") + '</p><div class="bar">' +
      (fixable ? btn(fresh?"fixFresh":"fix","安装或启用后打开","","primary",f.key) : "") +
      btn(fresh?"skipFresh":"skip","仅打开可用项","","soft",f.key) + "</div>");
    return;
  }
  const tabs = ids.filter(usable).map(id => createTab(id, fresh));
  if (!tabs.length) {
    dialog.close();

    return toast("收藏夹里还没有可用的计算器");
  }
  activate(tabs[0]);
}
function sideItem(id) {
  const p = installed(id);
  if (!p || pref(id).disabled) return "";
  return btn("open",p.name,p.icon,"nav item" + (active?.id === id ? " on" : ""),id);
}
function section(key, name, inner, extra = "", folder = false, collapsed = false) {
  const open = Object.hasOwn(state.sections,key) ? state.sections[key] : !collapsed;
  return '<details data-initial="' + open + '" data-section="' + esc(key) + '" ' + (open ? "open" : "") +
    '><summary>' + ico("more") + (folder ? ico("folder") + ico("folderOpen") : "") +
    '<span>' + esc(name) + "</span>" + extra + '</summary><div>' + inner + "</div></details>";
}
function renderFolders(parent = "") {
  return children(parent).map(f => section("group:"+f.key,f.name,
    f.ids.map(sideItem).join("") + renderFolders(f.key),
    (state.startFolder === f.key ? '<small>启动</small>' : "") + iconBtn("openGroup","play","全部打开 "+f.name,f.key) +
    iconBtn("groupMenu","dots","管理 "+f.name,f.key), true, true)).join("");
}
function categories(list,depth = 0, path = "") {
  const max = state.grouping === "auto" ? (Object.keys(state.installed).length <= 10 ? 0 : Object.keys(state.installed).length <= 50 ? 1 : 2)
    : Number(state.grouping);
  if (depth >= max) return list.map(p => sideItem(p.id)).join("");
  const groups = new Map();
  for (const p of list) {
    const k = p.paths[0].split("/")[depth] || "其他";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  return [...groups].map(([k,items]) => section("cat:"+path+k,k,
    items.length === 1 ? sideItem(items[0].id) : categories(items,depth+1,path+k+"/"),
    "<small>"+items.length+"</small>",true,true)).join("");
}
function sidebar() {
  const scroll = $("#sideScroll")?.scrollTop || 0;
  const nav = (a,n,i) => btn(a,n,i,"nav " + (route===a ? "on" : ""));
  const items = Object.values(state.installed).filter(p => usable(p.id));
  const count = updates().filter(p => !pref(p.id).locked).length;
  const recent = state.recent.filter(usable);
  $("aside").innerHTML =
    '<div class="brand"><div class="logo">' + "<i></i>".repeat(9) +
    '</div>LingLong Calc' + iconBtn("toggle","close","关闭侧栏","","phoneClose") +
    '</div><button class="search" data-do="search">' + ico("search") +
    "搜索计算器<kbd>" + (navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K") +
    "</kbd></button>" + nav("home","基础计算器","calc") +
    '<div id="sideScroll">' +
    section("favorites","我的收藏",renderFolders() + state.stars.map(sideItem).join("") ||
      "<small>新建收藏夹，或点星标收藏</small>",
      iconBtn("newGroup","plus","新建收藏夹")) +
    (recent.length ? section("recent","最近使用",recent.slice(0,5).map(sideItem).join("") +
      (recent.length>5 ? btn("recentList","查看全部","","nav") : ""),"",false,true) : "") +
    section("installed","已安装",items.length ? categories(items) : "<small>到插件市场添加计算器</small>",
      '<small>'+items.length+'</small>') + '</div><div class="foot">' +
    (portable ? "<small>便携模式 · 更改后请重新导出</small>" :
      temporary ? "<small>临时模式 · 请备份</small>" : "") +
    nav("market","插件市场" + (count ? " · "+count+" 个更新" : ""),"market") +
    '<div class="row">' + nav("settings","设置","settings") + themeControls() + "</div></div>";
  $("#sideScroll").scrollTop = scroll;
  theme();
}
$("aside").addEventListener("toggle", e => {
  if (!e.target.isConnected || !e.target.dataset.section) return;
  if ((state.sections[e.target.dataset.section] ?? e.target.dataset.initial === "true") === e.target.open) return;
  state.sections[e.target.dataset.section] = e.target.open;
  save();
},true);
