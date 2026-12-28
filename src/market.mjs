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
  '<div class="tile ' + (installed(p.id)&&pref(p.id).disabled?"inactive ":"") + p.icon + '">' + ico(p.icon) + "</div>";
const labelsOf = p => p.labels ?? [...p.inputs, ...p.outputs].map(f => f.label);
const packageSize = p => p.size ?? bytes(p);
function matches(p, q) {
  return [
    p.id, p.name, p.en?.name,...(p.en?.labels||[]),...(p.en?.tags||[]),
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
let selecting=false;
const expanded=new Set();
function selectable(p) {
  if(tab==="local")return !!installed(p.id) && !pendingJob(jobs.get(p.id));
  if(pendingJob(jobs.get(p.id)))return false;
  return tab==="updates" ? canUpgrade(p) : compatible(p) && !installed(p.id) && p.paths.every(path=>validPath(path));
}
function check(list,label) {
  if(!selecting)return "";
  const ids=[...new Set(list.filter(selectable).map(p=>p.id))];
  const count=ids.filter(id=>chosen.has(id)).length;
  const attr=!ids.length?"disabled":count===ids.length?"checked":count?"data-mixed":"";
  return '<label class="pick"><input type="checkbox" aria-label="'+esc(label)+
    '" data-ids="'+esc(ids.join(","))+'" '+attr+'></label>';
}
function selection(){
  return marketItems().filter(p=>chosen.has(p.id)&&selectable(p));
}
// The installed list includes imported packages and plugins no longer on the feed.
function installedSummary(p){
  const cfg=pref(p.id), next=marketMap().get(p.id);
  const status=cfg.disabled?L("已禁用","Disabled"):L("已启用","Enabled");
  const version="v"+p.version+(next&&newer(next)?" → "+next.version:"");
  return [status,version,cfg.locked?L("已锁定","Pinned"):"",
    state.sources[p.id]==="local"?L("本地导入","Local import"):""].filter(Boolean).join(" · ");
}
function localTargets(list,action){
  if(action==="update")return list.map(p=>marketMap().get(p.id)).filter(canUpgrade);
  if(action==="remove")return list;
  return list.filter(p=>!!pref(p.id).disabled===(action==="enable"));
}
function managementButtons(list){
  const labels={update:L("升级","Update"),enable:L("启用","Enable"),
    disable:L("禁用","Disable"),remove:L("卸载","Uninstall")};
  return '<div class="management">'+Object.entries(labels).map(([key,name])=>{
    const count=localTargets(list,key).length;
    return '<button data-do="manageSelected" data-id="'+key+'" '+(count?"":"disabled")+'>'+
      name+' <b>'+count+'</b></button>';
  }).join("")+'</div>';
}
function removeInstalled(ids){
  for(const id of ids){
    for(const key of ["installed","sources","prefs","previous"])delete state[key][id];
    jobs.delete(id);
  }
  for(const key of ["stars","recent"])state[key]=state[key].filter(id=>!ids.has(id));
  // Folder templates intentionally retain IDs so they can offer reinstallation.
}
async function manageSelected(action,confirmed=false){
  if(!selecting || tab!=="local" || !["update","enable","disable","remove"].includes(action))return;
  const targets=localTargets(selection(),action);
  if(action==="update")return startBatch(targets,true);
  const ids=new Set(targets.map(p=>p.id)), count=ids.size;
  const removing=action==="remove", disabling=action==="disable";
  const tabs=desk.filter(t=>ids.has(t.pkg?.id)).length;
  if(confirmed){
    const reviewed=all("dialog .localConfirm [data-target]");
    if(count!==reviewed.length || reviewed.some(el=>!ids.has(el.dataset.target))){
      dialog.close();
      listing();
      return toast(L("所选插件状态已变化，请重新确认","Selection changed. Review it again."));
    }
  }
  if(!count)return;
  if(!confirmed && (removing || (disabling && tabs))){
    const title=removing?L("卸载所选插件","Uninstall selected plugins"):L("禁用所选插件","Disable selected plugins");
    const warning=removing?L("将删除本机插件、偏好、回退版本和星标。保留收藏夹条目和原始文件。",
      "Removes installed copies, preferences, rollback versions and stars. Folder entries and original files stay intact."):"";
    pop(title,'<div class="localConfirm">'+(warning?"<p>"+warning+"</p>":"")+
      (tabs?"<p>"+L("将关闭 "+tabs+" 个标签页，未保存的输入会丢失。",tabs+" open tabs will close. Unsaved inputs will be lost.")+"</p>":"")+
      '<div class="localTargets">'+targets.map(p=>'<div data-target="'+esc(p.id)+'">'+esc(local(p).name)+
        '<small>'+esc(p.id)+' · v'+esc(p.version)+'</small></div>').join("")+'</div>'+
      '<div class="bar">'+btn("close",L("取消","Cancel"),"","soft")+
      btn("confirmLocal",(removing?L("确认卸载","Uninstall"):L("确认禁用","Disable"))+" ("+count+")","","primary",action)+'</div></div>');
    return;
  }
  if(removing || disabling){
    // Keep confirmation modal until IndexedDB commits and the list is ready.
    const confirm=dialog.querySelector("[data-do=confirmLocal]");
    if(confirm)confirm.disabled=true;
    prune(t=>!ids.has(t.pkg.id),false);
  }
  if(removing)removeInstalled(ids);
  else for(const id of ids)setting(id,{disabled:disabling});
  selecting=false;
  const label=removing?L("已卸载 ","Uninstalled "):disabling?L("已禁用 ","Disabled "):L("已启用 ","Enabled ");
  await finish(label+count+L(" 项"," plugins"),true);
}
async function startBatch(list,update){
  if(!list.length)return;
  selecting=false;
  chosen.clear();
  dialog.close();
  market();
  const work=applySelection(list,update);
  showQueue();
  await work;
}
function review(){
  const list=selection();
  if(!list.length){dialog.close();return;}
  const managing=tab==="local";
  pop(managing?L("已选插件","Selected plugins"):tab==="updates"?L("待更新","Pending updates"):L("待安装","Pending installs"),
    '<div id="review">'+list.map(p=>'<div class="job"><div>'+esc(local(p).name)+globe(p)+fileInfo(p)+
      '<small>'+esc(managing?installedSummary(p):"v"+p.version+" · "+(packageSize(p)/1024).toFixed(1)+" KB")+'</small></div>'+
      iconBtn("unpick","close",L("移除 ","Remove ")+local(p).name,p.id)+'</div>').join("")+
      (managing?managementButtons(list):btn("batch",tab==="updates"?L("更新所选","Update selected"):L("安装所选","Install selected"),"","primary"))+'</div>');
}
function action(p) {
  const id = p.id;
  if(pendingJob(jobs.get(id)))return btn("queue",L("队列中","Queued"),"","soft");
  if (!installed(id) && !compatible(p)) return L('<small>不兼容 · API ','<small>Incompatible · API ') + p.api + '</small>';
  if (!installed(id)) return btn("install", L("获取","Get"), "", "primary", id);
  const cfg = pref(id);
  const candidate = lookup(id);
  const open = cfg.disabled ? btn("enable", L("启用","Enable"), "", "soft", id)
    : btn("open", L("打开","Open"), "", "primary", id);
  return open + (cfg.locked ? L('<small class="locked">已锁定</small>','<small class="locked">Pinned</small>')
    : newer(candidate) ? btn("update", L("更新","Update"), "", "soft", id) : "");
}
function card(p, rank=0, key="") {
  p=local(p);
  const id = p.id, old = installed(id);
  const v = old && newer(lookup(id))
    ? old.version + " → " + lookup(id).version : "v" + (old || p).version;
  const summary = p.tags.slice(0,3).join(" · ") || p.description;
  const date=state.dates?.[id]?.[key];
  const managing=selecting && tab==="local";
  const desc = managing ? installedSummary(old) : tab === "local" || tab === "updates" ? v + " · " + summary : date?date+" · "+summary:summary;
  const op=selecting ? (selectable(p)?"":'<small>'+(pendingJob(jobs.get(id))?L("队列中","Queued"):
    old ? L("已安装","Installed"):L("不可选","Unavailable"))+'</small>') : action(p);
  return '<article>'+(rank?'<b class="rank">'+rank+'</b>':"")+check([p],p.name)+
    '<button class="product" data-do="'+(managing?"toggleLocal":"detail")+'" data-id="'+esc(id)+'" '+
    (managing?'aria-pressed="'+chosen.has(id)+'" '+(selectable(p)?"":"disabled"):"")+'>'+
    tile(p)+'<span class="productText"><strong>'+esc(p.name)+globe(p)+fileInfo(p)+'</strong><small>'+esc(desc)+
    '</small></span></button>'+(op?'<div class="productActions">'+op+'</div>':"")+'</article>';
}
function marketItems() {
  if (tab === "local") return Object.values(state.installed);
  if (tab === "updates") return updates();
  return catalog();
}
function inCategory(path) {
  return !category || path === category || path.startsWith(category + "/");
}
function marketMenu() {
  pop(L("市场工具","Market tools"),
    btn("source",L("市场来源","Catalog source"),"settings","nav") +
    (state.feed ? btn("refresh",L("检查更新","Check for updates"),"recent","nav") : "") +
    (tab==="browse"?"":btn("sortBy",sort==="name"?L("恢复默认排序","Default order"):L("按名称排序","Sort by name"),"down","nav")) +
    (state.checked ? L("<small>上次同步 ","<small>Last sync ")+new Date(state.synced||state.checked).toLocaleString()+"</small>" : ""));
}
function updateCount(){
  const el=$('.shopTabs [data-id=updates]'), n=catalog().filter(canUpgrade).length;
  if(el)el.textContent=L("更新","Updates")+(n?" "+n:"");
}
function market() {
  head(L("插件市场","Marketplace"),iconBtn("queue","queue",L("安装队列","Install queue"))+
    iconBtn("marketMenu","dots",L("市场工具","Market tools")));
  queueStatus();
  const tabs = {categories:L("分类","Categories"),browse:L("探索","Explore"),local:L("已安装","Installed"),updates:L("更新","Updates")};
  const categoryTab=tab==="categories";
  const layout=categoryTab?state.categoryView:state.layout;
  page.innerHTML = '<div class="wrap shop'+(selecting?' picking':'')+'">'+
    '<div class="shopHeader"><nav class="shopTabs">'+Object.entries(tabs).map(([k,n])=>
      btn("tab",n,"","tab"+(tab===k?" active":""),k)).join("")+'</nav>'+
    '<div class="tools'+(categoryTab?" categoryTools":"")+'"><label>'+ico("search")+
    L('<input type="search" id="filter" aria-label="筛选插件" placeholder="搜索计算器、分类或功能" value="','<input type="search" id="filter" aria-label="Filter plugins" placeholder="Search calculators and categories" value="')+esc(query)+'"></label>'+
    (tab==="browse"?"":["grid","list"].map(k=>iconBtn("layout",k,k==="grid"?L("平铺","Grid"):L("列表","List"),k,
      layout===k?"view on":"view")).join(""))+
    btn("multi",selecting?L("取消","Cancel"):L("多选","Select"),"",selecting?"primary":"soft")+'</div></div>'+
    (tab==="updates"&&!selecting?'<div class="bar">'+
      (state.feed?btn("refresh",L("检查更新","Check for updates"),"","soft"):"")+
      (updates().some(selectable)?btn("all",L("全部更新","Update all"),"","primary"):"")+'</div>':"")+
    '<div id="categories"></div><div id="listing"></div><div id="tray"></div></div>';
  updateCount();
  listing();
}
const categoryScroll = new Map();
function selectCategory(id) {
  const up = !id || category.startsWith(id + "/");
  if (!query) categoryScroll.set(category, page.scrollTop);
  category = id;
  query = "";
  $("#filter").value = "";
  listing();
  page.scrollTop = up ? categoryScroll.get(id) || 0 : 0;
}
function categoryDraft(key){
  const paths=[...categoryIndex(taxonomy,[]).keys()].filter(k=>
    (k===key||k.startsWith(key+"/"))&&validPath(k));
  if(paths.length!==1){
    pop(L("选择三级分类","Choose a third-level category"),
      paths.map(k=>btn("categoryDraft",translatedPath(k).split("/").join(" › "),"","nav",k)).join("") ||
      L("请先同步最新分类表","Sync the latest category registry first"));
    return;
  }
  settings("", "ai");
  $("#goal").value=L("插件分类","Category")+" · "+paths[0]+"\n";
  renderPrompt();
  $("#goal").focus();
}
const draftButton=key=>btn("categoryDraft",L("用 AI 开发插件","Create with AI"),"code","draftLink",key);
function products(list,cards=false) {
  return '<div class="products'+(cards?" cards":"")+'">'+list.map(p=>card(p)).join("")+'</div>';
}
function categoryNav(items) {
  const index=categoryIndex(taxonomy,items);
  const needle=query.trim().toLowerCase(), prefix=category?category+"/":"";
  const children=key=>index.get(key)?.children || [];
  const members=key=>[...index.get(key).ids].map(id=>marketMap().get(id));
  const keys=needle?[...index.keys()].filter(k=>k&&k.startsWith(prefix)&&
    (k.split("/").pop()+" "+translatedPath(k,true).split("/").pop()).toLowerCase().includes(needle)):children(category);
  const crumbs=category?category.split("/"):[];
  const trail=category?'<nav class="crumbs">'+btn("category",L("全部分类","All categories"))+
    crumbs.map((n,i)=>{
      const key=crumbs.slice(0,i+1).join("/");
      return ico("more")+btn("category",catLabel(key),"","",key);
    }).join("")+"</nav>":"";
  function tileFor(key){
    const size=index.get(key).ids.size;
    const title=needle?translatedPath(key).split("/").join(" › "):catLabel(key);
    return '<div class="choice">'+check(members(key),title)+'<button data-do="category" style="--ink:'+groupInfo(key)[0].color+
      '" data-id="'+esc(key)+'">'+catArt(key)+'<span>'+esc(title)+'</span><small>'+
      size+L(" 项",size===1?" item":" items")+'</small></button></div>';
  }
  function branch(key){
    const list=members(key), kids=children(key), open=expanded.has(key);
    const row='<div class="branch">'+check(list,catLabel(key))+
      '<button data-do="expand" data-id="'+esc(key)+'" aria-expanded="'+open+'">'+
      ico("more")+catArt(key)+'<span>'+esc(catLabel(key))+'</span><small>'+list.length+'</small></button></div>';
    return row+(open?'<div class="subcats">'+(kids.length?kids.map(branch).join(""):
      list.length?products(list):'<small>'+L("该分类暂无插件","No plugins in this category yet")+'</small>')+
      draftButton(key)+'</div>':"");
  }
  const rows=state.categoryView==="list"&&!needle;
  const mode=rows?"directory":needle?"categoryRows":"shelves";
  const blocks=keys.map(k=>rows?'<section>'+branch(k)+'</section>':tileFor(k));
  // Keep neighbouring columns still as one category expands.
  const body=rows&&twoColumns.matches&&keys.length>1?[0,1].map(i=>
    '<div class="stacked">'+blocks.filter((_,n)=>n%2===i).join("")+'</div>').join(""):blocks.join("");
  const heading=needle?L("匹配的分类","Matching categories"):category?L("下级分类","Subcategories"):L("全部分类","All categories");
  const second=keys.flatMap(children), third=second.flatMap(children);
  const stats=!category&&!needle?L(keys.length+" 个一级 · "+second.length+" 个二级 · "+third.length+" 个三级",
    keys.length+" groups · "+second.length+" subgroups · "+third.length+" topics"):keys.length;
  const sourceNote=!state.checked&&!items.length&&!category&&!needle?
    '<div class="catalogHint">'+L("未同步市场，当前仅显示分类","Showing categories only")+
    btn("officialFeed",L("连接 GitHub 市场","Connect GitHub catalog"),"","soft")+'</div>':"";
  $("#categories").innerHTML=trail+sourceNote+(category&&keys.length?draftButton(category):"")+(keys.length?
    '<div class="categoryTitle"><h3>'+heading+'</h3><small>'+stats+'</small></div><div class="'+mode+'">'+body+'</div>':"");
  return {nested:rows&&keys.length,hasGroups:keys.length};
}
const twoColumns=matchMedia("(min-width: 1060px)");
twoColumns.addEventListener("change",()=>{if(route==="market"&&tab==="categories")listing();});
const wideRanks=matchMedia("(min-width: 1160px)");
wideRanks.addEventListener("change",()=>{if(route==="market"&&tab==="browse")listing();});
function rankings(list){
  const titles={first:L("最新上传","New arrivals"),updated:L("最近更新","Recently updated")};
  const keys=Object.keys(titles);
  $("#categories").innerHTML=wideRanks.matches?"":'<div class="ll-nav timeline">'+keys.map(k=>
    '<button data-do="timeline" data-id="'+k+'" aria-pressed="'+(timeline===k)+'">'+titles[k]+'</button>').join("")+'</div>';
  const shown=new Set();
  const html=(wideRanks.matches?keys:[timeline]).map(key=>{
    const order=key==="first"?"order":"updateOrder";
    const date=p=>state.dates?.[p.id]?.[key]||"";
    const seq=p=>state.dates?.[p.id]?.[order]??state.dates?.[p.id]?.order??-1;
    const top=list.slice().sort((a,b)=>date(b).localeCompare(date(a))||seq(b)-seq(a)||a.id.localeCompare(b.id)).slice(0,10);
    const rows=top.map((p,i)=>{shown.add(p);return card(p,i+1,key);}).join("");
    return '<section>'+(wideRanks.matches?'<h3>'+titles[key]+'</h3>':"")+'<div class="products">'+rows+'</div></section>';
  }).join("");
  return {html:'<div class="ranks">'+html+'</div>',shown:[...shown]};
}
function renderTray(list){
  const tray=$("#tray");
  if(!selecting){tray.innerHTML="";return;}
  const selected=selection(), hidden=selected.filter(p=>!list.includes(p)).length;
  const size=selected.reduce((n,p)=>n+packageSize(p),0);
  const action=tab==="updates"?L("更新","Update"):L("安装","Install");
  const managing=tab==="local";
  const pendingLabel=managing?L("已选 ","Selected "):tab==="updates"?L("待更新 ","To update "):L("待安装 ","To install ");
  tray.innerHTML='<div class="batch">'+check(list,L("全选结果","Select results"))+
    '<div class="trayText"><button data-do="review" '+(selected.length?"":"disabled")+'>'+
    (selected.length?pendingLabel+selected.length+" · "+(size/1024).toFixed(1)+" KB ›":L("全选当前结果","Select all results"))+
    '</button>'+(hidden?'<small>'+L("含隐藏 ","Hidden ")+hidden+'</small>':"")+'</div>'+
    (selected.length?btn("clearPicks",L("清空","Clear"),"","soft")+
      (managing?managementButtons(selected):btn("batch",action,"","primary")):"")+'</div>';
  all(".shop [data-mixed]").forEach(el=>el.indeterminate=true);
}
const foldedStatus=new Set();
function installedGroups(list){
  return ["disabled","enabled"].map(key=>{
    const disabled=key==="disabled", open=!foldedStatus.has(key);
    const items=list.filter(p=>!!pref(p.id).disabled===disabled);
    if(!items.length)return "";
    const name=disabled?L("已禁用","Disabled"):L("已启用","Enabled");
    return '<section class="statusGroup" data-status="'+key+'"><div class="statusHead">'+
      check(items,name)+'<button data-do="foldStatus" data-id="'+key+'" aria-expanded="'+open+'">'+
      '<span>'+name+'</span><small>'+items.length+'</small>'+ico("down")+'</button></div>'+
      (open?products(items,state.layout==="grid"):"")+'</section>';
  }).join("");
}
function listing(){
  if(!$("#listing"))return;
  if(selecting && $("#review") && dialog.open)review();
  const items=marketItems(), deep=tab==="categories";
  const list=items.filter(p=>p.paths.some(inCategory)&&matches(p,query));
  if(sort==="name"&&tab!=="browse")list.sort((a,b)=>local(a).name.localeCompare(local(b).name,L("zh","en")));
  const {nested,hasGroups}=deep?categoryNav(list):{};
  if(!deep)$("#categories").innerHTML="";
  let html="", shown=list;
  if(nested || (!list.length&&hasGroups))html="";
  else if(!list.length&&deep&&category&&!query.trim()){
    html='<div class="empty box zeroCategory">'+catArt(category)+'<h3>'+esc(catLabel(category))+'</h3><p>'+
      L("该分类暂无插件","No plugins in this category yet")+'</p>'+draftButton(category)+
      (!state.checked?btn("officialFeed",L("连接市场","Connect catalog"),"","soft"):"")+'</div>';
  } else if(!list.length){
    const empty=query?L("没有匹配的计算器","No results"):tab==="local"?L("还没有安装插件","No installed plugins"):
      tab==="updates"?(state.checked?L("暂无可用更新","Up to date"):L("尚未同步市场","Catalog not synced")):
      state.checked?L("市场暂无插件","Catalog empty"):L("选择插件来源","Choose a plugin source");
    html='<div class="empty box">'+ico("market")+"<h3>"+empty+"</h3>"+
      (tab==="local"&&!query?btn("tab",L("浏览市场","Browse plugins"),"","soft","categories"):
      !items.length&&!query&&!category&&!state.feed?btn("officialFeed",L("连接 GitHub 市场","Connect GitHub catalog"),"","primary"):"")+'</div>';
  } else if(tab==="browse"&&!query.trim()){
    ({html,shown}=rankings(list));
  } else if(tab==="local"){
    html=installedGroups(list);
  } else {
    const title=deep?'<div class="categoryTitle"><h3>'+esc(catLabel(category)||L("全部","All"))+L("计算器"," calculators")+'</h3>'+
      (category&&!hasGroups?draftButton(category):"")+'</div>':"";
    html=title+products(list,(deep?state.categoryView:state.layout)==="grid"&&(!selecting||tab==="local"));
  }
  $("#listing").innerHTML=html;
  renderTray(shown);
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
      (state.dates?.[id] && (!old||state.sources[id]===state.feed) ?
        L("首次上传 ","Uploaded ")+esc(state.dates[id].first)+L(" · 市场更新 "," · Market update ")+esc(state.dates[id].updated)+"<br>":"")+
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
      if(/\.llcalc$/i.test(file.name))must(file.size<=65536,L("插件超过 64 KiB","Plugin exceeds 64 KiB"));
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
    pending = packages(array,!!restoreData);
    must(restoreData || pending.every(p=>p.paths.every(path=>validPath(path))),L("请同步分类并选择已登记的三级路径","Sync categories and choose a registered three-level path"));
    pop(
      L("确认本地导入","Confirm local import"),
      L("<p>本地包不会自动关联在线市场。","<p>Local packages are independent of online updates. ") +
        (restoreData ? L("将合并插件，同 ID 插件会被替换。备份中的收藏夹、星标和显示偏好将覆盖本机对应设置。","Matching plugin IDs will be replaced. Saved folders, stars and display preferences replace local ones when present.") : "") +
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
const marketViews=new Map();
function switchTab(k,restore=false) {
  dialog.close();
  if(!restore){marketViews.clear();categoryScroll.clear();foldedStatus.clear();}
  if(restore&&k!==tab)marketViews.set(tab,{query,category,scroll:page.scrollTop});
  const view=restore&&k!==tab?marketViews.get(k):null;
  if(!(["categories","browse"].includes(tab)&&["categories","browse"].includes(k))){ selecting=false;chosen.clear(); }
  tab = k;
  query = view?.query||"";
  category = view?.category||"";
  go("market");
  page.scrollTop=view?.scroll||0;
}
