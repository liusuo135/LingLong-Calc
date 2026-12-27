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
  switch (a) {
    case "toggle":
      if (mobile.matches) $("#shell").classList.toggle("open");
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
      const current = all("#categories [aria-pressed=true]").at(-1);
      current?.focus({ preventScroll: true });
      break;
    }
    case "home":
    case "star":
    case "recent":
      go(a);
      break;
    case "market":
      switchTab("browse");
      break;
    case "settings":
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
      state.daily = $("#daily").checked;
      state.auto = $("#auto").checked;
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
      state.layout = "tree";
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
      const update = tab === "updates";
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
      await refresh();
      break;
    case "enable":
    case "disable":
      setting(id, { disabled: a === "disable" });
      finish();
      if (
        (route === "plugin" && active.id === id) ||
        ["star", "recent"].includes(route)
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
      input.accept = ".llcalc,.json";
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
      break;
    case "focus":
      $('[data-edge="' + id + '"]').focus();
      break;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do]");
  if (b) dispatch(b.dataset.do, b.dataset.id);
});
document.addEventListener("change", (e) => {
  const f = e.target;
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
  if (field || edge) recompute();
});
document.addEventListener("focusin", (e) => {
  if (active?.diagram && e.target.matches("[data-field], [data-edge]")) recompute();
});
document.addEventListener("keydown", (e) => {
  if (dialog.open) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    dispatch("search");
    return;
  }
  if (e.key === "Escape" && $("#shell").classList.contains("open")) {
    $("#shell").classList.remove("open");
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
go("home");
if (state.feed && state.daily && Date.now() - state.checked > 86400000)
  refresh(true);
