const folderBy = key => state.folders.find(f => f.key === key);
const children = key => state.folders.filter(f => f.parent === key);
const descendants = f => [f, ...children(f.key).flatMap(descendants)];
const groupIds = f => [...new Set(descendants(f).flatMap(x => x.ids))];
const newKey = () => crypto.randomUUID?.() ||
  [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2,"0")).join("");
function folderData(rows) {
  if (!Array.isArray(rows) || rows.length > 500) throw Error(L("收藏夹格式不正确","Invalid folder format"));
  const result = [], seen = new Map();
  for (const row of rows) {
    const depth = row.parent ? seen.get(row.parent) + 1 : 1;
    must(depth <= 5 && typeof row.key === "string" && /^[a-z0-9-]{1,50}$/.test(row.key) &&
      !seen.has(row.key) && typeof row.name === "string" && row.name.trim() &&
      row.name.length <= 40 && Array.isArray(row.ids) && row.ids.length <= 500 &&
      row.ids.every(id => typeof id === "string" && /^[a-z][a-z0-9.-]{1,60}$/.test(id)),
      L("收藏夹无效或层级超过五层","Invalid folder or more than five levels"));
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
  pop(L("导入收藏夹","Import folder"), "<p>" + esc(rows[0].name) + L(" · 共 "," · Total ") + rows.length +
    L(" 个文件夹。仅导入名称和插件引用。</p>"," folders. Only names and references will be imported.</p>") + btn("confirmFolders",L("确认导入","Import"),"","primary"));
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
  pop(f ? L("管理收藏夹","Manage folder") : L("新建收藏夹","New folder"),
    L('<input id="folderName" aria-label="收藏夹名称" maxlength="40" placeholder="例如：常用计算" value="','<input id="folderName" aria-label="Folder name" maxlength="40" placeholder="e.g. Daily tools" value="') +
    esc(draft.name) + '"><div id="members"></div><div class="bar">' +
    btn("saveFolder",L("保存","Save"),"","primary") + btn("cancelFolder",L("取消","Cancel"),"","soft") + "</div>");
  members();
  $("#folderName").focus();
}
function members() {
  const ids = [...new Set([...draft.ids, ...Object.keys(state.installed)])];
  $("#members").innerHTML = L("<h3>选择计算器</h3>","<h3>Choose calculators</h3>") + (ids.map(id => {
    const i = draft.ids.indexOf(id);
    return '<div class="row"><label class="grow"><input type="checkbox" data-member="' +
      esc(id) + '" ' + (i >= 0 ? "checked" : "") + "> " + esc(local(installed(id))?.name || id) +
      "</label>" + (i > 0 ? iconBtn("up","up",L("上移","Move up"),id) : "") +
      (i >= 0 && i < draft.ids.length-1 ? iconBtn("down","down",L("下移","Move down"),id) : "") + "</div>";
  }).join("") || L("<p>安装插件后即可添加计算器。</p>","<p>Install plugins to add calculators.</p>"));
}
function groupMenu(f) {
  pop(f.name,btn("openGroup",L("全部打开","Open all"),"play","nav",f.key) +
    btn("freshGroup",L("全部以新标签页打开","Open all in new tabs"),"plus","nav",f.key) +
    btn("editGroup",L("编辑名称、成员与排序","Edit name, members and order"),"settings","nav",f.key) +
    btn("child",L("新建子文件夹","New subfolder"),"folder","nav",f.key) +
    btn("startup",state.startFolder === f.key ? L("取消启动时打开","Remove from startup") : L("启动时打开","Open on startup"),"star","nav",f.key) +
    btn("exportGroup",L("导出收藏夹","Export folder"),"","nav",f.key) +
    btn("removeGroup",L("删除收藏夹","Delete folder"),"","nav danger",f.key));
}
function openGroup(f, fresh, skip = false) {
  const ids = groupIds(f);
  const blocked = ids.filter(id => !usable(id));
  if (!skip && blocked.length) {
    const fixable = blocked.some(id => installed(id) || compatible(lookup(id)));
    pop(L("部分计算器不可用","Unavailable calculators"), "<p>" + blocked.map(id =>
      esc(local(installed(id))?.name || local(lookup(id))?.name || id) +
      (installed(id) ? L(" · 已禁用"," · Disabled") : compatible(lookup(id)) ? L(" · 未安装"," · Not installed") : L(" · 请先同步市场或本地导入"," · Sync or import first"))
    ).join("<br>") + '</p><div class="bar">' +
      (fixable ? btn(fresh?"fixFresh":"fix",L("安装或启用后打开","Install or enable and open"),"","primary",f.key) : "") +
      btn(fresh?"skipFresh":"skip",L("仅打开可用项","Open available only"),"","soft",f.key) + "</div>");
    return;
  }
  const tabs = ids.filter(usable).map(id => createTab(id, fresh));
  if (!tabs.length) {
    dialog.close();

    return toast(L("收藏夹里还没有可用的计算器","No available calculators in folder"));
  }
  activate(tabs[0]);
}
function sideItem(id) {
  const p = installed(id);
  if (!p || pref(id).disabled) return "";
  return btn("open",local(p).name,p.icon,"nav item" + (active?.id === id ? " on" : ""),id).replace("</button>",()=>globe(p)+"</button>");
}
function section(key, name, inner, extra = "", folder = false, collapsed = false) {
  const open = Object.hasOwn(state.sections,key) ? state.sections[key] : !collapsed;
  return '<details data-initial="' + open + '" data-section="' + esc(key) + '" ' + (open ? "open" : "") +
    '><summary>' + ico("more") + (key.startsWith("cat:") ? catArt(key.slice(4)) : folder ? ico("folder") + ico("folderOpen") : "") +
    '<span>' + esc(name) + "</span>" + extra + '</summary><div>' + inner + "</div></details>";
}
function renderFolders(parent = "") {
  return children(parent).map(f => section("group:"+f.key,f.name,
    f.ids.map(sideItem).join("") + renderFolders(f.key),
    (state.startFolder === f.key ? L('<small>启动</small>','<small>Startup</small>') : "") + iconBtn("openGroup","play",L("全部打开 ","Open all ")+f.name,f.key) +
    iconBtn("groupMenu","dots",L("管理 ","Manage ")+f.name,f.key), true, true)).join("");
}
function categories(list,depth=0,path="",max=state.grouping === "auto" ?
  (list.length<=10 ? 0 : list.length<=50 ? 1 : list.length<=150 ? 2 : 3) : Number(state.grouping)) {
  if (depth >= max) return list.map(p => sideItem(p.id)).join("");
  const groups = new Map(), direct=[];
  for (const p of list) {
    const k = p.paths[0].split("/")[depth];
    if(!k){ direct.push(sideItem(p.id)); continue; }
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  return direct.join("") + [...groups].map(([k,items]) => section("cat:"+path+k,catLabel(path+k),
    categories(items,depth+1,path+k+"/",max),
    "<small>"+items.length+"</small>",true,true)).join("");
}
function sidebar() {
  const scroll = $("#sideScroll")?.scrollTop || 0;
  const nav = (a,n,i) => btn(a,n,i,"nav " + (route===a ? "on" : ""));
  const items = Object.values(state.installed).filter(p => usable(p.id));
  const count = catalog().filter(canUpgrade).length;
  const recent = state.recent.filter(usable);
  $("aside").innerHTML =
    '<div class="brand"><div class="logo">' + "<i></i>".repeat(9) +
    '</div>LingLong Calc' + iconBtn("toggle","close",L("关闭侧栏","Close sidebar"),"","phoneClose") +
    '</div><button class="search" data-do="search">' + ico("search") +
    L("搜索计算器<kbd>","Search<kbd>") + (navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K") +
    "</kbd></button>" + nav("home",L("基础计算器","Calculator"),"calc") +
    '<div id="sideScroll">' +
    section("favorites",L("我的收藏","Favorites"),renderFolders() + state.stars.map(sideItem).join("") ||
      L("<small>新建收藏夹，或点星标收藏</small>","<small>Star a plugin or add a folder</small>"),
      iconBtn("newGroup","plus",L("新建收藏夹","New folder"))) +
    (recent.length ? section("recent",L("最近使用","Recent"),recent.slice(0,5).map(sideItem).join("") +
      (recent.length>5 ? btn("recentList",L("查看全部","Show all"),"","nav") : ""),"",false,true) : "") +
    section("installed",L("已安装","Installed"),items.length ? categories(items) : L("<small>到插件市场添加计算器</small>","<small>Add calculators in Marketplace</small>"),
      '<small>'+items.length+'</small>') + '</div><div class="foot">' +
    (portable ? L("<small>便携模式 · 更改后请重新导出</small>","<small>Portable · Export after changes</small>") :
      temporary ? L("<small>临时模式 · 请备份</small>","<small>Temporary · Back up your data</small>") : "") +
    nav("market",L("插件市场","Marketplace") + (count ? " · "+count+L(" 个更新"," updates") : ""),"market") +
    nav("choose",L("本地导入","Local import"),"fileImport") +
    '<div class="row">' + nav("settings",L("设置","Settings"),"settings") + themeControls() + "</div></div>";
  $("#sideScroll").scrollTop = scroll;
  theme();
}
$("aside").addEventListener("toggle", e => {
  if (!e.target.isConnected || !e.target.dataset.section) return;
  if ((state.sections[e.target.dataset.section] ?? e.target.dataset.initial === "true") === e.target.open) return;
  state.sections[e.target.dataset.section] = e.target.open;
  save();
},true);
