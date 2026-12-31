const version = "v0.2.0-alpha.3";
const project = "https://github.com/liusuo135/LingLong-Calc";

function searchResults() {
  const q = $("#global").value.trim().toLowerCase();
  const rows = desk.filter((t) => tabName(t).toLowerCase().includes(q));
  const matches = categoryMatches(q);
  $("#matches").innerHTML =
    rows.map((t) => btn("switch", tabName(t), tabIcon(t), "nav", t.key)).join("") +
    (desk[0].name.toLowerCase().includes(q) ? btn("newTab", L("新建标签页", "New tab"), "plus", "nav") : "") +
    (matches.length
      ? categoryLinks(matches)
      : rows.length
        ? ""
        : !directory
          ? L("<p>分类尚未载入</p>", "<p>Categories not loaded</p>")
          : L("<p>没有匹配的标签页或分类</p>", "<p>No matching tabs or categories</p>"));
}
function search() {
  drawer(false);
  pop(
    L("搜索计算器", "Search calculators"),
    '<input type="search" id="global" aria-label="' +
      L("搜索标签页或分类", "Search tabs or categories") +
      '" placeholder="' +
      L("输入标签页、分类或关键词", "Tab name, category or keyword") +
      '"><div id="matches"></div>',
  );
  $("#global").focus();
  loadDirectory();
  searchResults();
}
async function dispatch(action, id) {
  const t = desk.find((item) => item.key === id),
    f = folderBy(id);
  switch (action) {
    case "home":
      return activate(desk[0]);
    case "toggleLocal":
      if (selecting && tab === "local" && canPick(id)) {
        if (chosen.has(id)) chosen.delete(id);
        else chosen.add(id);
        selectionTray();
      }
      return;
    case "clearPicks":
      chosen.clear();
      return selectionTray();
    case "reviewPicks": return reviewPicks();
    case "unpick":
      chosen.delete(id);
      selectionTray();
      return chosen.size ? reviewPicks() : dialog.close();
    case "timeline":
      timeline = id;
      listing();
      if (selecting) selectionTray();
      return;
    case "foldStatus":
      if (foldedStatus.has(id)) foldedStatus.delete(id);
      else foldedStatus.add(id);
      listing();
      if (selecting) selectionTray();
      return;
    case "openPackage": return launchInstalled(id);
    case "packageDetail": return packageDetail(id);
    case "permissions": return showPermissions(id);
    case "install": return enqueue([id]);
    case "enable":
    case "disable":
    case "remove": return manage(action,[id]);
    case "confirmRemove": return manage("uninstall",removal);
    case "cancelJob": {
      const j = jobs.get(id);
      if (!j) return;
      j.cancelled = true;
      if (j.controller) j.controller.abort();
      else if (j.status === "waiting") j.status = "cancelled";
      return refreshProducts();
    }
    case "bulk": {
      const ids = [...chosen].filter(k => eligible(k,id));
      return id === "install" || id === "update" ? enqueue(ids) : manage(id,ids);
    }
    case "market":
      return navigate("market");
    case "search":
      return search();
    case "toggle":
      if (mobile.matches) return drawer(!$("#shell").classList.contains("open"));
      state.fold = !state.fold;
      theme();
      return save();
    case "close":
      return dialog.close();
    case "theme":
      state.theme = id;
      theme();
      return save();
    case "officialFeed":
    case "clearFeed": {
      const input = $("#feed");
      input.value = action === "officialFeed" ? officialBase+"index.json" : "";
      input.setCustomValidity("");
      return;
    }
    case "saveFeed": return saveFeed();
    case "choose": return chooseLocal();
    case "stopLocal": return dialog.close("stop");
    case "settings":
      drawer(false);
      return settings();
    case "panel":
      return settings(id);
    case "license":
      return pop(
        L("开源与商业授权", "Licensing"),
        '<p><a target="_blank" rel="noopener" href="' +
          project +
          '/blob/rebuild/LICENSE">GPL-3.0-only ↗</a></p>' +
          '<a target="_blank" rel="noopener" href="' +
          project +
          '/blob/rebuild/COMMERCIAL.md">' +
          L("商业授权", "Commercial licensing") +
          " ↗</a>",
      );
    case "installApp":
      if (!installPrompt) return;
      await installPrompt.prompt();
      installPrompt = null;
      return settings("app");
    case "key":
      return press(id);
    case "back":
      return press("back");
    case "languages":
      return pop(L("语言","Language"),[["system",L("跟随系统","System")],["zh","简体中文"],["en","English"]]
        .map(([value,title])=>btn("setLanguage",title+(value===state.language ? "  ✓" : ""),"","nav",value)).join(""));
    case "setLanguage":
      state.language=id;
      dialog.close();
      refreshLanguage();
      return save();
    case "categoryGuide": return showGuide(id);
    case "exportData": return exportBackup();
    case "importData": return importBackup();
    case "resetData": return confirmReset();
    case "copyGuide": {
      const field = $("#aiGuide");
      try {
        await navigator.clipboard.writeText(field.value);
        toast(L("提示词已复制","Prompt copied"));
      } catch {
        field.focus();
        field.select();
        toast(L("请手动复制选中的提示词","Copy the selected prompt manually"));
      }
      return;
    }
    case "copy":
      try {
        await navigator.clipboard.writeText(current.calc.value);
        toast(L("已复制", "Copied"));
      } catch {
        toast(L("无法访问剪贴板", "Clipboard unavailable"));
      }
      return;
    case "history":
      return historyList();
    case "clearHistory":
      historyRows.length = 0;
      return historyList();
    case "reuse":
      current.calc.reset();
      current.calc.value = historyRows[id].value;
      current.calc.fresh = true;
      dialog.close();
      return display();
    case "tabs":
      return tabList();
    case "newTab":
      return activate(addTab());
    case "switch":
      return activate(t);
    case "options":
      return tabOptions(t);
    case "duplicate":
      return activate(addTab((t.name.slice(0, 32) + " " + (serial + 2)).slice(0, 40)));
    case "rename":
      if (!$("#newTitle").value.trim()) return $("#newTitle").focus();
      t.name = $("#newTitle").value.trim();
      dialog.close();
      headForTabs();
      return remember();
    case "dismiss":
      return prune((row) => row !== t);
    case "others":
      return prune((row) => row === t);
    case "right":
      return prune((row, i) => i <= desk.indexOf(t));
    case "favorite": return editFavorites(id);
    case "saveFavorites": return saveFavorites(id);
    case "favoriteNew": return editGroup(null,"",id);
    case "newGroup":
      return editGroup();
    case "saveFolder":
      return saveFolder();
    case "groupMenu":
      return groupMenu(f);
    case "child":
      return editGroup(null, id);
    case "editGroup":
      return editGroup(f);
    case "up":
    case "down":
      return moveGroup(f, action === "up" ? -1 : 1);
    case "removeGroup":
      return pop(
        L("删除收藏夹？", "Delete folder?"),
        "<p>" +
          esc(f.name) +
          L(" 及其子文件夹将被删除。</p>", " and all subfolders will be deleted.</p>") +
          btn("deleteGroup", L("确认删除", "Delete"), "", "primary", id),
      );
    case "deleteGroup":
      return deleteGroup(f);
    case "queue":
      return showQueue();
    case "filterOptions": return showFilters();
    case "clearOptions": return setFilters([]);
    case "applyOptions": return setFilters(all("#filterOptions input:checked").map(box=>box.value),$("#installSource")?.value);
    case "marketMenu":
      return marketMenu();
    case "refresh":
      dialog.close();
      return loadDirectory(true);
    case "category":
      return openCategory(id);
    case "tab":
      if (![tab,id].every(k => k === "categories" || k === "browse")) {
        chosen.clear();
        selecting = false;
      }
      tab = id;
      page.scrollTop = 0;
      return market();
    case "layout":
      state[layoutKey()] = id;
      save();
      return market();
    case "multi":
      chosen.clear();
      selecting = !selecting;
      return market();
  }
}
function headForTabs() {
  renderTabs();
  if (route !== "market") $(".phoneTitle").textContent = tabName(current);
}
// Expand existing markup without requiring a category model or a fixed depth.
function toggleBranch(button) {
  const panel = button.closest(".branch")?.nextElementSibling;
  if (!panel?.classList.contains("subcats")) return;
  panel.hidden = button.getAttribute("aria-expanded") === "true";
  const id = button.dataset.id;
  if (panel.hidden) expanded.delete(id);
  else {
    expanded.add(id);
    panel.innerHTML = branchContent(directory.allNodes.get(id));
  }
  button.setAttribute("aria-expanded", String(!panel.hidden));
  if (selecting) selectionTray();
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("button[data-do]");
  if (!button || button.disabled) return;
  e.preventDefault();
  if (button.dataset.do === "expand" && button.closest("#categories")) return toggleBranch(button);
  dispatch(button.dataset.do, button.dataset.id);
});
document.addEventListener("input", (e) => {
  if (e.target.id === "global") searchResults();
  if (["folderName","feed"].includes(e.target.id)) e.target.setCustomValidity("");
  if (e.target.id === "filter") {
    filters.set(tab, e.target.value);
    page.scrollTop = 0;
    if (tab === "categories") showDirectory();
    else listing();
    if (selecting) selectionTray();
  }
});
document.addEventListener("change", (e) => {
  const field = e.target;
  if (selecting && field.matches(".shop [data-ids]")) {
    for (const id of field.dataset.ids.split(",")) {
      if (field.checked && canPick(id)) chosen.add(id);
      else chosen.delete(id);
    }
    return selectionTray();
  }
  switch (field.id) {
    case "policy":
      return setPolicy(field);
    case "auto":
      state.auto = field.checked;
      save();
      autoCheck();
      return;
    case "grouping":
      state.grouping = field.value;
      sidebar();
      break;
    case "startupMotion":
      state.startupMotion = field.checked;
      break;
    case "resume":
      state.resume = field.checked;
      return remember();
    case "density":
      state.density = field.value;
      theme();
      break;
    case "language":
      state.language = field.value;
      refreshLanguage();
      break;
    default:
      return;
  }
  save();
});
// A dialog restores its opener. Only explicit Tab navigation should activate
// that button with Enter. Pointer focus and restored focus belong to the keypad.
let tabNavigation = false;
document.addEventListener(
  "pointerdown",
  () => {
    tabNavigation = false;
  },
  true,
);
dialog.addEventListener("close", () => {
  tabNavigation = false;
  if (!dialog.open && route === "home" && !$("#shell").classList.contains("open")) {
    $("output").tabIndex = -1;
    $("output").focus({ preventScroll: true });
  }
});
document.addEventListener("keydown", (e) => {
  if (e.isComposing || e.defaultPrevented) return;
  if (e.key === "Tab") {
    tabNavigation = true;
    return;
  }
  if (dialog.open) {
    if (e.key === "Enter" && e.target.id === "feed") { e.preventDefault(); return saveFeed(); }
    if (e.key === "Enter" && !e.isComposing && ["newTitle", "folderName"].includes(e.target.id)) {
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
  if (e.key === "Enter" && tabNavigation && e.target.matches("button,summary,a")) return;
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    route !== "home" ||
    $("#shell").classList.contains("open") ||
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
    tabNavigation = false;
    if (!(k === "=" && e.repeat)) press(k);
  }
});
window.addEventListener("resize", () => {
  if (route === "home") display();
});
applyLanguage();
theme();
startManager();
playStartup();
setupPWA();
