async function finish(msg,waitForSave=false) {
  chosen.clear();
  const saved=save();
  if(waitForSave)await saved;
  dialog.close();
  sidebar();
  if (route === "market") market();
  if (msg) toast(msg);
}
async function dispatch(a, id) {
  const p = installed(id);
  const t = desk.find(x => x.key === id), group = folderBy(id);
  switch (a) {
    case "requestData": case "allowData": await networkAction(a==="allowData");break;
    case "promptSync": await syncPrompt(true);break;
    case "copyPrompt": case "copyReport": await copyDeveloper(a);break;
    case "validatePlugin": checkDraft();break;
    case "installDraft": checkDraft(); if(!$("#report [data-do=installDraft]"))break; await importFiles([new File([$("#draftJSON").value],"draft.llcalc")]);break;
    case "panel": settings("",id); break;
    case "source": sourcePanel(); break;
    case "pickSource":
      $("#feed").value = id==="github" ? officialFeed : "";
      $("#feed").setCustomValidity("");
      break;
    case "marketMenu": marketMenu(); break;
    case "timeline": timeline=id;listing();break;
    case "sortBy":
      dialog.close();
      sort = sort === "name" ? "default" : "name";
      listing();
      break;
    case "installApp":
      await installPrompt?.prompt();
      installPrompt = null;
      break;
    case "switch": activate(t); break;
    case "tabs": tabList(); break;
    case "dismiss": prune(x => x !== t); break;
    case "options": tabOptions(t); break;
    case "newInstance": activate(createTab(id,true)); break;
    case "duplicate": activate(createTab(t.pkg.id,true)); break;
    case "rename":
      t.name = $("#newTitle").value.trim();
      activate(t);
      break;
    case "others": prune(x => x === t); break;
    case "right": {
      const end = desk.indexOf(t);
      prune((x,i) => i <= end);
      break;
    }
    case "recentList":
      pop(L("最近使用","Recent"),state.recent.map(sideItem).join(""));
      break;
    case "newGroup": editGroup(null,"",id); break;
    case "child": editGroup(null,id); break;
    case "editGroup": editGroup(group); break;
    case "cancelFolder": dialog.close(); break;
    case "up":
    case "down": {
      const i = draft.ids.indexOf(id);
      draft.ids.splice(i + (a==="up"?-1:1),0,draft.ids.splice(i,1)[0]);
      members();
      break;
    }
    case "saveFolder": {
      draft.name = $("#folderName").value.trim();
      if (!draft.name) { $("#folderName").focus(); break; }
      const rows = state.folders.filter(f => f.key !== draft.key);
      if (rows.some(f => f.parent === draft.parent && f.name === draft.name)) {
        $("#folderName").setCustomValidity(L("同级名称重复","Duplicate folder name"));
        $("#folderName").reportValidity();
        break;
      }
      const old = folderBy(draft.key);
      try {
        if (old) Object.assign(old,draft);
        else state.folders = folderData([...rows,draft]);
      } catch (err) { pop(L("无法保存","Save failed"),esc(err.message)); break; }
      state.sections.favorites = true;
      if (draft.parent) state.sections["group:"+draft.parent] = true;
      storeFolders(L("收藏夹已保存","Folder saved"));
      break;
    }
    case "groupMenu": groupMenu(group); break;
    case "startup":
      state.startFolder = state.startFolder === id ? "" : id;
      if (state.startFolder) { state.resume = false; state.session = null; }
      storeFolders(state.startFolder ? L("启动时将打开此收藏夹","Folder will open on startup") : L("已取消","Cancelled"));
      break;
    case "removeGroup":
      pop(L("删除收藏夹？","Delete folder?"),L("<p>将删除此目录及其子目录，保留插件和已打开的标签。</p>","<p>Removes subfolders but keeps plugins and open tabs.</p>") +
        btn("deleteGroup",L("确认删除","Delete"),"","primary",id));
      break;
    case "deleteGroup": {
      const gone = new Set(descendants(group));
      state.folders = state.folders.filter(x => !gone.has(x));
      if (!folderBy(state.startFolder)) state.startFolder = "";
      storeFolders(L("已删除收藏夹","Folder deleted"));
      break;
    }
    case "exportGroup":
      download(group.name.replace(/[^\w\u4e00-\u9fff-]/g,"_")+".llfolder",
        {format:"llfolder-1",folders:[{...group,parent:""},...descendants(group).slice(1)]});
      break;
    case "confirmFolders":
      state.folders.push(...pendingFolders);
      state.sections.favorites = true;
      storeFolders(L("已导入收藏夹","Folder imported"));
      break;
    case "openGroup":
    case "freshGroup":
    case "skip":
    case "skipFresh":
      openGroup(group,a==="freshGroup" || a==="skipFresh",a.startsWith("skip"));
      break;
    case "fix":
    case "fixFresh": {
      const ids = groupIds(group);
      const res = await transfer(ids.filter(x => !installed(x)).map(lookup).filter(Boolean),false);
      if (!res) break;
      ids.filter(installed).forEach(x => setting(x,{disabled:false}));
      sidebar();
      save();
      openGroup(group,a==="fixFresh",true);
      if (ids.some(x => !usable(x))) toast(L("部分插件仍不可用，可在插件市场重试","Some plugins are unavailable. Retry in Marketplace."));
      break;
    }
    case "assign":
      pop(L("加入收藏夹","Add to folder"),state.folders.map(f =>
        '<label class="nav"><input type="checkbox" data-assign="'+f.key+'" '+
        (f.ids.includes(id)?"checked":"")+"> "+esc(f.name)+"</label>").join("") +
        btn("newGroup",L("新建收藏夹","New folder"),"plus","nav",id) +
        btn("assignSave",L("完成","Done"),"","primary",id));
      break;
    case "assignSave":
      all("[data-assign]").forEach(el => {
        const f = folderBy(el.dataset.assign);
        if (el.checked && !f.ids.includes(id)) f.ids.push(id);
        if (!el.checked) f.ids = f.ids.filter(x => x !== id);
      });
      storeFolders(L("收藏夹已更新","Folder updated"));
      break;

    case "toggle":
      if (mobile.matches) drawer(!$("#shell").classList.contains("open"));
      else {
        state.fold = !state.fold;
        theme();
        save();
      }
      break;
    case "close":
      dialog.close();
      break;
    case "theme":
      state.theme = id;
      theme();
      save();
      break;
    case "categoryDraft": categoryDraft(id); break;
    case "expand": {
      expanded.has(id)?expanded.delete(id):expanded.add(id);
      listing();
      all(".branch button").find(b=>b.dataset.id===id)?.focus({preventScroll:true});
      break;
    }
    case "category":
      selectCategory(id);
      break;
    case "home":
      go(a);
      break;
    case "market":
      expanded.clear(); selecting=false;chosen.clear();
      switchTab("categories");
      syncCatalog();
      break;
    case "settings":
      drawer(false);
      settings();
      break;
    case "license":
      pop(
        L("许可与源码","License and source"),
        L('<p>LingLong Calc · 玲珑工坊</p><p>项目自身代码按 GPL-3.0-only 提供，无担保。遵守 GPL 可商用。闭源分发等其他安排须由相关权利人另行书面授权。</p><a href="'+project+'" target="_blank" rel="noreferrer">源码与商业授权说明</a><pre style="white-space:pre-wrap">','<p>LingLong Calc · LingLong Studio</p><p>is licensed under GPL-3.0-only without warranty. Under GPL commercial use is permitted. Contact the rights holders for other arrangements.</p><a href="'+project+'" target="_blank" rel="noreferrer">Source and licensing</a><pre style="white-space:pre-wrap">') +
          esc(licenseText) +
          "</pre>",
      );
      break;
    case "saveSettings": {
      const url = $("#feed").value.trim();
      if (url) {
        let u;
        try {
          u = new URL(url);
        } catch {}
        if (
          !u ||
          u.username ||
          u.password ||
          !(
            u.protocol === "https:" ||
            (u.protocol === "http:" &&
              ["localhost", "127.0.0.1"].includes(u.hostname))
          )
        ) {
          $("#feed").setCustomValidity(L("请填写有效的 HTTPS 地址","Enter a valid HTTPS URL"));
          $("#feed").reportValidity();
          return;
        }
      }
      const changed = url !== state.feed;
      if (changed) {
        chosen.clear();expanded.clear();selecting=false;
        state.cache = [];state.dates={};state.synced=0;
        state.checked = 0;
        state.feed = url;
      }

      finish(L("设置已保存","Settings saved"));
      if (changed && url) await refresh();
      break;
    }
    case "backup":
      backup();
      break;
    case "portable":
      portableExport();
      break;
    case "folder":
      await folder();
      break;
    case "folderIn":
    case "folderOut":
      await folderAction(a === "folderOut");
      break;
    case "key":
      press(id);
      break;
    case "back":
      press("back");
      break;
    case "copy":
      try {
        await navigator.clipboard.writeText(calc.value);
        toast(L("结果已复制","Result copied"));
      } catch {
        pop(L("复制结果","Copy result"), '<input readonly value="' + esc(calc.value) + '">');
        $("dialog input").select();
      }
      break;
    case "history":
      historyList();
      break;
    case "reuse":
      calc.reset();
      calc.value = state.history[id].split(" ").at(-1);
      calc.fresh = true;
      dialog.close();
      display();
      break;
    case "clear":
      state.history = [];
      save();
      historyList();
      break;
    case "search":
      drawer(false);
      pop(
        L("搜索插件","Search plugins"),
        L('<input id="global" placeholder="名称、功能、分类或关键词"><div id="matches"></div>','<input id="global" placeholder="Name, feature, category or keyword"><div id="matches"></div>'),
      );
      $("#global").focus();
      searchResults();
      break;
    case "tab":
      switchTab(id,true);
      break;
    case "foldStatus":
      if(foldedStatus.has(id))foldedStatus.delete(id);else foldedStatus.add(id);
      listing();
      document.querySelector('[data-do=foldStatus][data-id="'+id+'"]')?.focus({preventScroll:true});
      break;
    case "layout":
      if (tab === "categories") { state.categoryView = id; categoryScroll.clear(); }
      else state.layout = id;
      save();
      market();
      break;
    case "multi":
      $("#toast").textContent="";
      selecting=!selecting;
      chosen.clear();
      market();
      break;
    case "review": review(); break;
    case "clearPicks": chosen.clear(); listing(); break;
    case "unpick": chosen.delete(id);listing();break;
    case "queue": showQueue();break;
    case "cancelJob": {
      const job=jobs.get(id);
      if(job?.status==="waiting")settle(job,"cancelled");
      listing();
      break;
    }
    case "retryJob": {
      const job=jobs.get(id);
      if(job?.status==="failed"){
        const item=marketMap().get(id);
        if(item&&job.source===state.feed&&item.version===job.item.version&&item.sha256===job.item.sha256&&
          (job.update?newer(item)&&!pref(id).locked:!installed(id)))await applySelection([item],job.update);
        else toast(L("请回到市场重新选择","Select this plugin again in the catalog"));
      }
      break;
    }
    case "clearJobs":
      for(const [key,j] of jobs)if(!pendingJob(j))jobs.delete(key);
      queueStatus();break;
    case "open":
      if (p && !pref(id).disabled) go("plugin", p);
      break;
    case "detail":
      detail(id);
      break;
    case "install":
      await applySelection([lookup(id)]);
      break;
    case "toggleLocal":
      if(selecting && tab==="local" && p && selectable(p)){
        chosen.has(id)?chosen.delete(id):chosen.add(id);
        listing();
        all('[data-do=toggleLocal]').find(b=>b.dataset.id===id)?.focus({preventScroll:true});
      }
      break;
    case "manageSelected":
    case "confirmLocal":
      await manageSelected(id,a==="confirmLocal");
      break;
    case "batch":
      if(tab!=="local")await startBatch(selection(),tab==="updates");
      break;
    case "update":
    case "all":
      await applySelection(updates().filter(x => a === "all" || x.id === id), true);
      break;
    case "officialFeed":
    {
      const url = officialFeed;
      if (!state.feed && url && !checking && !transferring) {
        state.feed = url;
        await refresh();
        if (!state.checked && state.feed === url) state.feed = "";
        await save();
        if (route === "market") market();
      }
      break;
    }
    case "refresh":
      dialog.close();
      await refresh();
      break;
    case "enable":
    case "disable":
      const leaving = active?.id === id;
      setting(id, { disabled: a === "disable" });
      if (a === "disable") prune(x => x.pkg.id !== id);
      finish();
      if (
        leaving
      )
        switchTab("local");
      break;
    case "remove":
      pop(
        L("卸载 ","Uninstall ") + local(p).name,
        L("<p>只删除浏览器中的插件及回退版本，保留磁盘文件。</p>","<p>Only the installed copy and rollback data will be removed.</p>") +
          btn("confirmRemove", L("确认卸载","Uninstall"), "", "primary", id),
      );
      break;
    case "confirmRemove":
      if(pendingJob(jobs.get(id))){
        dialog.close();
        toast(L("请等队列任务结束后再卸载","Wait for the queued task to finish before uninstalling"));
        break;
      }
      prune(x => x.pkg.id !== id);
      removeInstalled(new Set([id]));
      save();
      switchTab("local");
      break;
    case "rollback": {
      const prev = state.previous[id];
      install(prev.pkg, prev.source);
      setting(id, { locked: true });
      finish(L("已回退并锁定版本，下次打开生效","Rolled back and pinned. Reopen to apply."));
      break;
    }
    case "export":
      try {
        const entry = p || lookup(id);
        download(id + ".llcalc", p || await resolvePackage(entry, state.feed));
      } catch (err) {
        toast(L("导出失败 · ","Export failed · ") + err.message);
      }
      break;
    case "choose": {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      // iOS Files can gray out unknown extensions. Validate after selection.
      drawer(false);
      input.onchange = () => importFiles([...input.files]);
      input.click();
      break;
    }
    case "accept":
      accept();
      break;
    case "favorite":
      state.stars = state.stars.includes(id)
        ? state.stars.filter((x) => x !== id)
        : [id, ...state.stars];
      save();
      sidebar();
      $('[data-do="favorite"]').classList.toggle(
        "on",
        state.stars.includes(id),
      );
      break;
    case "example":
    case "reset":
      current.request=null;current.fetched=null;
      current.touched={};
      for(const input of all(".proxy input[type=text]"))input.value="";
      current.notes={};
      for(const input of all("[data-field]")) input.autoFill=false;
      if(a==="reset" && active.table) {
        current.book=newBook();sheetRender(local(active));
      }
      for(const f of active.inputs) putBase(f,a==="reset"?null:active.tests[0].in[f.id]);
      recompute();
      remember();
      break;
    case "focus":
      $('[data-edge="' + id + '"]').focus();
      break;
  }
}
document.addEventListener("click", (e) => {
  const badge=e.target.closest("[data-net-id]");
  if(badge && !badge.closest(".netNote")) {
    e.preventDefault();
    const id=badge.dataset.netId;
    const sheet=badge.closest(".sheet");
    const plugin=sheet?desk.find(t=>t.key===sheet.dataset.key)?.pkg:
      badge.closest("article") && tab!=="local"?lookup(id):installed(id)||lookup(id);
    if(online(plugin)) pop(local(plugin).name,networkNote(plugin));
    return;
  }
  const b = e.target.closest("[data-do]");
  if (b) {
    if (b.closest("summary")) e.preventDefault();
    dispatch(b.dataset.do, b.dataset.id);
  }
});
document.addEventListener("change", (e) => {
  const f = e.target;
  if(f.id==="language") {
    state.language=f.value;
    applyLanguage();
    if(route==="market") {sidebar();market();} else activate(current);
    settings(); save(); return;
  }
  if(f.dataset.unit) return changeUnit(f);
  if (f.dataset.member) {
    const id = f.dataset.member;
    draft.ids = f.checked ? [...draft.ids,id] : draft.ids.filter(x => x !== id);
    members();
  }
  if (["auto","daily","startupMotion"].includes(f.id)) { state[f.id] = f.checked; save(); }
  if (f.id === "density") { state.density = f.value; theme(); save(); }
  if (f.id === "grouping") { state.grouping = f.value; sidebar(); save(); }
  if (f.id === "resume") {
    state.resume = f.checked;
    if (!state.resume) state.session = null;
    else { state.startFolder = ""; remember(); }
    save();
  }
  if (f.dataset.ids) {
    for (const id of f.dataset.ids.split(","))
      f.checked ? chosen.add(id) : chosen.delete(id);
    const picks=all(".shop input[data-ids]"),i=picks.indexOf(f);
    listing();
    all(".shop input[data-ids]")[i]?.focus({preventScroll:true});
  }
  if (f.id === "sort") {
    sort = f.value;
    listing();
  }
  if (f.id === "policy") {
    setting(f.dataset.id, {
      locked: f.value === "3",
      auto: f.value === "0" ? null : f.value === "1",
    });
    save();
    if (route === "market") market();
    detail(f.dataset.id);
  }
});
document.addEventListener("input", (e) => {
  e.target.setCustomValidity?.("");
  if (e.target.id === "global") searchResults();
  if (e.target.id === "filter") {
    query = e.target.value;
    page.scrollTop=0;
    foldedStatus.clear();
    listing();
  }
  const { field, edge } = e.target.dataset;
  if (edge || (field && $("[data-edge="+field+"]"))) {
    const attr = edge ? "field" : "edge";
    $('[data-' + attr + '="' + (field || edge) + '"]').value = e.target.value;
  }
  if (field || edge) {
    delete current.exact[field||edge];
    const f=inputBy(field||edge);
    (current.touched??={})[f.id]=true;
    if(f.control?.remember){
      setting(active.id,{defaults:{...pref(active.id).defaults,[f.id]:e.target.value}});
      save();
    }
    if (active.network?.field===(field||edge)) {current.request=null;current.fetched=null;}
    recompute(); remember();
  }
});
document.addEventListener("focusin", (e) => {
  if (active && visualsOf(active).some(v=>v.pins) && e.target.matches("[data-field], [data-edge]")) recompute();
});
document.addEventListener("keydown", (e) => {
  if (dialog.open) {
    if (e.key === "Enter" && !e.isComposing && ["newTitle","folderName"].includes(e.target.id)) {
      e.preventDefault();
      $("dialog [data-do=" + (e.target.id === "newTitle" ? "rename" : "saveFolder") + "]")?.click();
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    dispatch("search");
    return;
  }
  if (e.key === "Escape" && $("#shell").classList.contains("open")) {
    drawer(false);
    return;
  }
  if (
    e.key === "Enter" &&
    e.target.matches("button:focus-visible:not([data-do=key])")
  )
    return;
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    route !== "home" ||
    e.target.matches("input,select")
  )
    return;
  const k =
    {
      "/": "÷",
      "*": "×",
      "-": "−",
      Enter: "=",
      Backspace: "back",
      Escape: "AC",
      Delete: "AC",
    }[e.key] || e.key;
  if (/^[0-9.+%=×÷−]$/.test(k) || k === "AC" || k === "back") {
    e.preventDefault();
    press(k);
  }
});
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files]);
});
window.addEventListener("resize", () => {
  if (route === "home" && $("output")) display();
});
await restore();
applyLanguage();
theme();
home();
sidebar();
bootDesk();
playStartup();
setupPWA();
const syncPeriod=300000;
let marketTimer;
function syncCatalog(){
  if(state.feed&&navigator.onLine)refresh(true,true);
}
function syncVisibleMarket(){
  if(!document.hidden && route==="market" && Date.now()-(state.synced||0)>=syncPeriod)syncCatalog();
}
window.addEventListener("online",syncCatalog);
document.addEventListener("visibilitychange",syncVisibleMarket);
function scheduleMarketCheck(){
  clearTimeout(marketTimer);
  marketTimer=setTimeout(syncVisibleMarket,syncPeriod);
}
if(state.feed && state.daily && Date.now()-state.checked>86400000)refresh(true);
else syncCatalog();
