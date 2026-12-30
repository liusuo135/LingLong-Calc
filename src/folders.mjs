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
  function branch(rows, level, parent = "installed") {
    const order = new Map((state.installedOrder[parent] || []).map((id,i)=>[id,i]));
    const rank = id => order.get(id) ?? Infinity;
    if (level >= limit) rows.sort((a,b)=>rank(a.id)-rank(b.id));
    const groups = new Map();
    let html = "";
    for (const p of rows) {
      const path = directory?.allNodes.get(p.category)?.line || p.categoryPath;
      const node = level < limit && path?.[level];
      if (!node) {
        const marked = state.favorites.some(f => f.id === p.id);
        html += '<div class="row">'+btn("openPackage", pluginName(p), pluginIcon(p), "nav grow", p.id)+
          iconBtn("favorite","star",marked ? L("管理收藏","Manage favorites") : L("添加到收藏","Add to favorites"),
            p.id,marked ? "star marked" : "star")+'</div>';
        continue;
      }
      if (!groups.has(node.id)) groups.set(node.id, { node, members: [] });
      groups.get(node.id).members.push(p);
    }
    for (const { node, members } of [...groups.values()].sort((a,b)=>rank("cat:"+a.node.id)-rank("cat:"+b.node.id)))
      html += section("cat:" + node.id, labelOf(node), branch(members, level + 1, "cat:"+node.id),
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
    '<button class="nav localDrop" data-do="choose">'+ico("fileImport")+
    '<span>'+L("本地导入","Local import")+'<span class="dropHint">'+L("（可拖入）"," (Drop here)")+
    '</span></span><span class="dropReady">'+L("松开以导入","Release to import")+'</span></button>'+
    '<div class="row">' +
    nav("settings", L("设置", "Settings"), "settings") +
    iconBtn("languages","translate","语言 / Language") + themeControls() +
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
  // Keep unmatched backup references dormant until the plugin is installed.
  return state.favorites.filter(f => f.folder === key && installed.has(f.id)).map(({id}) => {
    const p = installed.get(id);
    return '<div class="row">'+btn("openPackage",pluginName(p),pluginIcon(p),"nav grow",id,p.disabled)+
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
  const selected = [...all("dialog [data-favorite]:checked")].map(box=>box.dataset.favorite);
  state.favorites = state.favorites.filter(f => f.id !== id || selected.includes(f.folder));
  for (const box of all("dialog [data-favorite]:checked")) {
    const folder = box.dataset.favorite;
    if (!state.favorites.some(f=>f.id===id && f.folder===folder)) state.favorites.push({folder,id});
    for (let f = folderBy(folder); f; f = folderBy(f.parent)) state.sections["group:"+f.key] = true;
  }
  state.sections.favorites = true;
  storeFolders(L("收藏已更新","Favorites updated"));
}

// Use a temporary gap while dragging. Commit only after a valid drop.
function bindSideSorting() {
  const aside = $("aside");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  const key = row => row.dataset.section || row.querySelector(".nav").dataset.id;
  const heading = row => row.matches("details") ? row.firstElementChild : row;
  const folder = list => list.parentElement.dataset.section.replace(/^(group:|favorites$)/,"");
  const rows = list => [...list.children].filter(r=>r.matches("details,.row"));
  let drag, blockClick = false;

  function animateChange(change) {
    const items = reduced.matches ? [] : [...aside.querySelectorAll("#sideScroll summary,#sideScroll .row")];
    const tops = items.map(r=>r.getBoundingClientRect().top);
    change();
    items.forEach((r,i)=>{
      const dy = tops[i]-r.getBoundingClientRect().top;
      if (dy && r.offsetHeight && tops[i]) r.animate([{translate:"0 "+dy+"px"},{translate:"0 0"}],
        {duration:175,easing:"ease-out"});
    });
  }
  function hover(target) {
    if (drag.hover === target) return;
    clearTimeout(drag.expand);
    drag.hover?.classList.remove("dropTarget");
    drag.hover = target;
    if (!target) return;
    target.classList.add("dropTarget");
    const group = target.parentElement;
    if (!group.open) drag.expand = setTimeout(()=>{ group.open = true; },550);
  }
  function preview() {
    const {x,y,row,origin,isFolder,gap} = drag;
    const hit = document.elementFromPoint(x,y);
    const item = hit?.closest("summary,.row");
    drag.valid = false;
    const root = hit?.closest("#sideScroll > details");
    if (!root || (root!==drag.root && (isFolder || drag.library || key(root)!=="favorites")))
      return hover(null);
    const library = key(root)==="favorites";
    if (hit === gap) { drag.valid = true; return; }
    let list, before = null, target = null;
    const sibling = item?.matches("summary") ? item.parentElement : item;
    if (sibling && root.contains(sibling)) {
      const rect = item.getBoundingClientRect();
      const ratio = (y-rect.top)/rect.height;
      if (library && sibling.matches("details") &&
          (sibling===root || !isFolder || (ratio>.25 && ratio<.75))) {
        target = item;
        list = sibling.lastElementChild;
      } else {
        if (sibling===root || sibling.matches("details")!==isFolder) return hover(null);
        list = sibling.parentElement;
        before = ratio<.5 ? sibling : sibling.nextElementSibling;
      }
    } else if (library && hit.closest("details")) {
      list = hit.closest("details").lastElementChild;
    } else return hover(null);
    if (!library && list!==origin) return hover(null);
    if (library) {
      const dest = folder(list);
      if (isFolder) {
        const f = folderBy(key(row).slice(6));
        if (row.contains(list) || children(dest).some(o=>o!==f && o.name===f.name)) return hover(null);
        if (!before) before = rows(list).find(r=>r.matches(".row")) || null;
      } else if (list!==origin && state.favorites.some(f=>f.folder===dest && f.id===key(row))) return hover(null);
    }
    hover(target);
    drag.valid = true;
    if (before===gap || (gap.parentElement===list && gap.nextElementSibling===before)) return;
    animateChange(()=>list.insertBefore(gap,before));
  }
  function commit() {
    const {row,gap,origin,library,isFolder} = drag;
    const list = gap.parentElement;
    gap.replaceWith(row);
    if (!library && list===origin) {
      const parent = origin.parentElement.dataset.section;
      const other = (state.installedOrder[parent] || []).filter(id=>id.startsWith("cat:")!==isFolder);
      state.installedOrder[parent] = rows(origin).map(key).concat(other);
      return;
    }
    const dest = folder(list);
    const data = isFolder ? state.folders : state.favorites;
    const find = (r,parent) => isFolder ? folderBy(key(r).slice(6)) :
      data.find(f=>f.id===key(r) && f.folder===parent);
    // Installed drops create a new reference. Only existing favorites move.
    const moved = library ? find(row,folder(origin)) : {id:key(row),folder:dest};
    const peers = rows(list).filter(r=>r.matches("details")===isFolder);
    const next = peers[peers.indexOf(row)+1];
    if (library) data.splice(data.indexOf(moved),1);
    moved[isFolder ? "parent" : "folder"] = dest;
    data.splice(next ? data.indexOf(find(next,dest)) : data.length,0,moved);
    if (isFolder) state.folders = children("").flatMap(descendants);
    if (dest) state.sections["group:"+dest] = true;
    state.sections.favorites = true;
  }
  function finish(drop=false) {
    if (!drag) return;
    clearTimeout(drag.timer);
    const {ghost,row,gap,origin,root,frame,valid} = drag;
    if (ghost) {
      cancelAnimationFrame(frame);
      hover(null);
      const ok = drop && valid && root.isConnected;
      if (ok) { commit(); save(); }
      const rect = (ok ? row : gap).getBoundingClientRect();
      const end = ok ? rect : drag.start;
      const id = key(row), parent = (ok ? row.parentElement : origin).parentElement.dataset.section;
      sidebar();
      const list = [...aside.querySelectorAll("details")].find(d=>key(d)===parent)?.lastElementChild;
      const landed = list && rows(list).find(r=>key(r)===id);
      const dest = landed && heading(landed).getBoundingClientRect();
      if (reduced.matches) ghost.remove();
      else {
        const pos = dest?.height ? dest : end;
        ghost.animate([{}, {left:pos.left+"px",top:pos.top+"px",transform:"none"}],
          {duration:200,easing:"cubic-bezier(.2,.85,.3,1.15)",fill:"forwards"}).onfinish=()=>ghost.remove();
      }
    }
    drag = null;
  }
  function lift() {
    const {row,start,origin} = drag;
    if (!row.isConnected) return finish();
    blockClick = true;
    touch = null;
    const ghost = drag.ghost = document.createElement("div");
    ghost.className = "sideFloat";
    ghost.setAttribute("aria-hidden","true");
    const label = document.createElement("span");
    label.textContent = row.querySelector("summary span,.nav").textContent;
    ghost.append(row.querySelector(".nav svg,summary svg:nth-child(2)").cloneNode(true),label);
    Object.assign(ghost.style,{width:start.width+"px",height:start.height+"px",left:start.left+"px",top:start.top+"px"});
    document.body.append(ghost);
    if (!reduced.matches) ghost.animate([{transform:"none"},{}],150);
    const gap = drag.gap = document.createElement("div");
    gap.className = "sideGap";
    gap.style.height = start.height+"px";
    origin.insertBefore(gap,row);
    row.classList.add("sideOrigin");
    if (drag.touch) navigator.vibrate?.(12);
    const scroll = $("#sideScroll");
    const box = getComputedStyle(scroll).overflowY==="visible" ? aside : scroll;
    function tick() {
      if (!row.isConnected) return finish();
      const r = box.getBoundingClientRect(), y = drag.y;
      if (y>=r.top && y<=r.bottom) {
        const dy = y<r.top+34 ? -6 : y>r.bottom-34 ? 6 : 0;
        if (dy) { box.scrollTop+=dy; preview(); }
      }
      drag.frame = requestAnimationFrame(tick);
    }
    tick();
  }
  aside.addEventListener("pointerdown",e=>{
    blockClick=false;
    if (drag || !e.isPrimary || e.button!==0 || e.target.closest(".icon")) return;
    const item = e.target.closest("#sideScroll summary,#sideScroll .row");
    if (!item) return;
    const row = item.matches("summary") ? item.parentElement : item;
    const root = row.closest("#sideScroll > details");
    if (!root || root===row) return;
    drag = {row,root,origin:row.parentElement,isFolder:row.matches("details"),
      library:key(root)==="favorites",start:item.getBoundingClientRect(),touch:e.pointerType==="touch",
      pointer:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,timer:setTimeout(lift,350)};
  });
  document.addEventListener("pointermove",e=>{
    if (!drag || drag.pointer!==e.pointerId) return;
    const dx=e.clientX-drag.x0, dy=e.clientY-drag.y0;
    if (!drag.ghost) {
      if (Math.hypot(dx,dy)>8) finish();
      return;
    }
    drag.x=e.clientX; drag.y=e.clientY;
    drag.ghost.style.left=drag.start.left+dx+"px";
    drag.ghost.style.top=drag.start.top+dy+"px";
    preview();
  });
  aside.addEventListener("touchmove",e=>{if (drag?.ghost && e.cancelable) e.preventDefault();},{passive:false});
  aside.addEventListener("contextmenu",e=>{if (drag) e.preventDefault();});
  document.addEventListener("pointerup",e=>{if (drag?.pointer===e.pointerId) finish(true);});
  document.addEventListener("pointercancel",()=>finish());
  window.addEventListener("blur",()=>finish());
  document.addEventListener("keydown",e=>{if (drag && e.key==="Escape") finish();});
  aside.addEventListener("click",e=>{
    if (blockClick && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); blockClick=false; }
  },true);
}
bindSideSorting();
