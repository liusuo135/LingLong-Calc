function finish(msg) {
  chosen.clear();
  save();
  dialog.close();
  sidebar();
  if (route === "market") market();
  if (msg) toast(msg);
}
async function dispatch(a, id) {
  const p = installed(id);
  const t = desk.find(x => x.key === id), group = folderBy(id);
  switch (a) {
    case "panel": settings("",id); break;
    case "source": sourcePanel(); break;
    case "pickSource":
      $("#feed").value = id==="github" ? officialFeed : id==="site" ? siteFeed() : "";
      $("#feed").setCustomValidity("");
      break;
    case "marketMenu": marketMenu(); break;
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
      pop("最近使用",state.recent.map(sideItem).join(""));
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
        $("#folderName").setCustomValidity("同级名称重复");
        $("#folderName").reportValidity();
        break;
      }
      const old = folderBy(draft.key);
      try {
        if (old) Object.assign(old,draft);
        else state.folders = folderData([...rows,draft]);
      } catch (err) { pop("无法保存",esc(err.message)); break; }
      state.sections.favorites = true;
      if (draft.parent) state.sections["group:"+draft.parent] = true;
      storeFolders("收藏夹已保存");
      break;
    }
    case "groupMenu": groupMenu(group); break;
    case "startup":
      state.startFolder = state.startFolder === id ? "" : id;
      if (state.startFolder) { state.resume = false; state.session = null; }
      storeFolders(state.startFolder ? "启动时将打开此收藏夹" : "已取消");
      break;
    case "removeGroup":
      pop("删除收藏夹？","<p>将删除此目录及其子目录，保留插件和已打开的标签。</p>" +
        btn("deleteGroup","确认删除","","primary",id));
      break;
    case "deleteGroup": {
      const gone = new Set(descendants(group));
      state.folders = state.folders.filter(x => !gone.has(x));
      if (!folderBy(state.startFolder)) state.startFolder = "";
      storeFolders("已删除收藏夹");
      break;
    }
    case "exportGroup":
      download(group.name.replace(/[^\w\u4e00-\u9fff-]/g,"_")+".llfolder",
        {format:"llfolder-1",folders:[{...group,parent:""},...descendants(group).slice(1)]});
      break;
    case "confirmFolders":
      state.folders.push(...pendingFolders);
      state.sections.favorites = true;
      storeFolders("已导入收藏夹");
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
      if (ids.some(x => !usable(x))) toast("部分插件仍不可用，可在插件市场重试");
      break;
    }
    case "assign":
      pop("加入收藏夹",state.folders.map(f =>
        '<label class="nav"><input type="checkbox" data-assign="'+f.key+'" '+
        (f.ids.includes(id)?"checked":"")+"> "+esc(f.name)+"</label>").join("") +
        btn("newGroup","新建收藏夹","plus","nav",id) +
        btn("assignSave","完成","","primary",id));
      break;
    case "assignSave":
      all("[data-assign]").forEach(el => {
        const f = folderBy(el.dataset.assign);
        if (el.checked && !f.ids.includes(id)) f.ids.push(id);
        if (!el.checked) f.ids = f.ids.filter(x => x !== id);
      });
      storeFolders("收藏夹已更新");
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
    case "category": {
      category = id;
      listing();
      if (tab === "categories") page.scrollTop = 0;
      else all(".chips button").find(b=>b.dataset.id===id)?.scrollIntoView({inline:"nearest",block:"nearest"});
      break;
    }
    case "home":
      go(a);
      break;
    case "market":
      switchTab("browse");
      break;
    case "settings":
      drawer(false);
      settings();
      break;
    case "license":
      pop(
        "许可与源码",
        '<p>LingLong Calc · 玲珑工坊</p><p>项目自身代码按 GPL-3.0-only 提供，无担保。遵守 GPL 可商用。闭源分发等其他安排须由相关权利人另行书面授权。</p><a href="https://github.com/liusuo135/LingLong-Calc" target="_blank" rel="noreferrer">源码与商业授权说明</a><pre style="white-space:pre-wrap">' +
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
          $("#feed").setCustomValidity("请填写有效的 HTTPS 地址");
          $("#feed").reportValidity();
          return;
        }
      }
      const changed = url !== state.feed;
      if (changed) {
        state.cache = [];
        state.checked = 0;
        state.feed = url;
      }

      finish("设置已保存");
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
        toast("结果已复制");
      } catch {
        pop("复制结果", '<input readonly value="' + esc(calc.value) + '">');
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
        "搜索插件",
        '<input id="global" placeholder="名称、功能、分类或关键词"><div id="matches"></div>',
      );
      $("#global").focus();
      searchResults();
      break;
    case "tab":
      switchTab(id);
      break;
    case "layout":
      state.layout = id;
      save();
      market();
      break;
    case "wizard":
      wizard();
      break;
    case "preset":
      if (id !== "3")
        chosen = new Set(
          catalog()
            .filter(
              (p) =>
                p.api === 1 && !installed(p.id) &&
                (id === "2" ||
                  (id === "1" && ["percent", "pythagoras"].includes(p.id))),
            )
            .map((p) => p.id),
        );
      tab = "wizard";
      save();
      query = "";
      category = "";
      go("market");
      break;
    case "open":
      if (p && !pref(id).disabled) go("plugin", p);
      break;
    case "detail":
      detail(id);
      break;
    case "install":
      await applySelection([lookup(id)]);
      break;
    case "batch": {
      const update = tab === "batchUpdates";
      const list = update ? updates() : catalog();
      await applySelection(list.filter(x => chosen.has(x.id)), update);
      break;
    }
    case "update":
    case "all":
      await applySelection(updates().filter(x => a === "all" || x.id === id), true);
      break;
    case "officialFeed":
    case "siteFeed": {
      const url = a === "officialFeed" ? officialFeed : siteFeed();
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
        "卸载 " + p.name,
        "<p>只删除浏览器中的插件及回退版本，保留磁盘文件。</p>" +
          btn("confirmRemove", "确认卸载", "", "primary", id),
      );
      break;
    case "confirmRemove":
      prune(x => x.pkg.id !== id);
      for (const m of ["installed", "sources", "prefs", "previous"])
        delete state[m][id];
      for (const m of ["stars", "recent"])
        state[m] = state[m].filter((x) => x !== id);
      save();
      switchTab("local");
      break;
    case "rollback": {
      const prev = state.previous[id];
      install(prev.pkg, prev.source);
      setting(id, { locked: true });
      finish("已回退并锁定版本，下次打开生效");
      break;
    }
    case "export":
      try {
        const entry = p || lookup(id);
        download(id + ".llcalc", p || await resolvePackage(entry, state.feed));
      } catch (err) {
        toast("导出失败 · " + err.message);
      }
      break;
    case "choose": {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = ".llcalc,.json,.llfolder";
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
      all("[data-edge]").forEach((el) => el.value = "");
      all("[data-field]").forEach(
        (f) =>
          (f.value =
            a === "reset" ? "" : (active.tests[0].in[f.dataset.field] ?? "")),
      );
      recompute();
      remember();
      break;
    case "focus":
      $('[data-edge="' + id + '"]').focus();
      break;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (b) {
    if (b.closest("summary")) e.preventDefault();
    dispatch(b.dataset.do, b.dataset.id);
  }
});
document.addEventListener("change", (e) => {
  const f = e.target;
  if (f.dataset.member) {
    const id = f.dataset.member;
    draft.ids = f.checked ? [...draft.ids,id] : draft.ids.filter(x => x !== id);
    members();
  }
  if (["auto","daily"].includes(f.id)) { state[f.id] = f.checked; save(); }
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
    listing();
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
    listing();
  }
  const { field, edge } = e.target.dataset;
  if (edge || (field && active?.diagram)) {
    const attr = edge ? "field" : "edge";
    $('[data-' + attr + '="' + (field || edge) + '"]').value = e.target.value;
  }
  if (field || edge) { recompute(); remember(); }
});
document.addEventListener("focusin", (e) => {
  if (active?.diagram && e.target.matches("[data-field], [data-edge]")) recompute();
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
theme();
home();
sidebar();
bootDesk();
setupPWA();
if (state.feed && state.daily && Date.now() - state.checked > 86400000)
  refresh(true);
