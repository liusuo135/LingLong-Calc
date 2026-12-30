// Load the public directory independently of the host. Never send search terms.
let catalogRequest;
const catalogCache = () => "ll-directory-1:" + state.feed;
let directory,
  loading = false,
  offline = false,
  selectedPath = "",
  lastSync = 0;
const expanded = new Set();
const labelOf = (node) => L(node.name, node.en);
const pathOf = (node) => node.line.map(labelOf).join(" › ");
const normalize = (text) => text.normalize("NFKC").toLowerCase().trim();
function parseDirectory([groups, paths]) {
  const allNodes = new Map(),
    counts = [0, 0, 0];
  function walk(group, line = []) {
    if (!group || typeof group !== "object" || Array.isArray(group) || !Object.keys(group).length)
      throw Error("Empty level");
    return Object.entries(group).map(([name, row]) => {
      const { id, en, icon, keywords = [] } = row;
      const ink = line[0]?.ink || row.color;
      const d = paths[icon];
      if (
        !/^[a-z0-9_.-]+$/.test(id) ||
        typeof id !== "string" ||
        allNodes.has(id) ||
        !name.trim() ||
        typeof en !== "string" ||
        !en.trim() ||
        !Array.isArray(keywords) ||
        !keywords.every((k) => typeof k === "string") ||
        !/^#[a-f0-9]{6}$/i.test(ink) ||
        typeof d !== "string" ||
        !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(d)
      )
        throw Error("Invalid directory entry");
      const node = { name, en, id, ink, d };
      node.line = [...line, node];
      node.terms = normalize([name, en, ...keywords].join(" "));
      allNodes.set(id, node);
      counts[line.length]++;
      if (line.length < 2) node.children = walk(row.children, node.line);
      else if (row.children) throw Error("More than three levels");
      return node;
    });
  }
  const roots = walk(groups);
  roots.sort((a, b) => Number(a.id === "other") - Number(b.id === "other"));
  return { roots, allNodes, counts };
}
function cachedDirectory() {
  try {
    const stored = state.feed && localStorage.getItem(catalogCache());
    if (stored) return parseDirectory(JSON.parse(stored));
  } catch { /* Use the network on the next load. */ }
}
directory = cachedDirectory();

async function loadDirectory(force = false) {
  if (!state.feed || loading || (!force && Date.now() - lastSync < 60000)) return;
  loading = true;
  const controller = catalogRequest = new AbortController();
  const plugins = loadPlugins(controller.signal).catch(() => null);
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const data = await Promise.all(
      ["categories", "icons"].map(async (name) => {
        const res = await marketFile(name + ".json",controller.signal);
        return res.json();
      }),
    );
    if (controller !== catalogRequest) return;
    directory = parseDirectory(data);
    if (installed.size && state.grouping !== "0") sidebar();
    const result = await plugins;
    if (controller !== catalogRequest) return;
    marketError = !result;
    if (result) {
      marketBadges=result.badges;
      marketItems=result.items.filter(item => directory.allNodes.get(item.category)?.line.length === 3);
    }
    if (!directory.allNodes.has(selectedPath)) selectedPath = "";
    lastSync = Date.now();
    offline = false;
    if (result) autoUpdate();
    try {
      localStorage.setItem(catalogCache(), JSON.stringify(data));
    } catch {
      /* memory only */
    }
    if (force) toast(marketError ? L("插件索引不可用","Plugin index unavailable") : L("市场已刷新", "Marketplace refreshed"));
  } catch {
    if (controller === catalogRequest) offline = marketError = true;
  } finally {
    clearTimeout(timeout);
    controller.abort();
    if (controller !== catalogRequest) return;
    catalogRequest = null;
    loading = false;
    if (route === "market" && tab === "categories") showDirectory();
    if (route === "market" && tab !== "categories") listing();
    if (route === "market" && selecting) selectionTray();
    if (dialog.open && $("#global")) searchResults();
  }
}
function art(n) {
  return (
    '<svg class="catArt" aria-hidden="true" style="color:' +
    n.ink +
    '" viewBox="0 0 24 24"><path d="' +
    n.d +
    '"/></svg>'
  );
}
function categoryMatches(q) {
  if (!directory || !q.trim()) return [];
  const terms = normalize(q).split(/\s+/);
  return [...directory.allNodes.values()]
    .filter(
      (n) =>
        terms.every((t) => n.line.some((p) => p.terms.includes(t))) && terms.some((t) => n.terms.includes(t)),
    )
    .sort((a, b) => a.line.length - b.line.length);
}
function categoryLinks(rows, marketView = false) {
  return (
    '<div class="categoryRows">' +
    rows
      .map(
        (n) =>
          '<div class="choice">' + (marketView ? pickBox(pluginsFor(n),pathOf(n)) : "") +
          '<button data-do="category" data-id="' +
          n.id +
          '">' +
          art(n) +
          "<span>" +
          esc(pathOf(n)) +
          "</span>" +
          ico("more") +
          "</button></div>",
      )
      .join("") +
    "</div>"
  );
}
function childrenCount(n) {
  const count = pluginsFor(n).length;
  if (selecting || facets.size || !n.children) return count + L(" 个插件", count === 1 ? " plugin" : " plugins");
  return n.children.length + L(" 个子分类", n.children.length === 1 ? " subcategory" : " subcategories");
}
function guideButton(n) {
  return selecting ? "" : btn("categoryGuide",L("用 AI 创建插件","Create plugin with AI"),"spark","guideButton",n?.id ?? "");
}
function showGuide(id) {
  const node=directory?.allNodes.get(id);
  if (id && !node) return;
  pop(L("用 AI 创建插件","Create plugin with AI"),
    '<textarea readonly id="aiGuide" aria-label="AI">'+esc(developmentPrompt(node))+'</textarea>'+
    btn("copyGuide",L("复制提示词","Copy prompt"),"copy","primary"));
  dialog.dataset.category=id;
  if (node) $("#aiGuide").scrollTop=$("#aiGuide").scrollHeight;
}
function branchContent(n) {
  return guideButton(n)+(n.children ? n.children.filter(visibleCategory).map(treeRow).join("") :
    productCards(pluginsFor(n),true) || L("<small>该分类暂无插件</small>","<small>No plugins in this category</small>"));
}
function treeRow(n) {
  const open = expanded.has(n.id), members = pluginsFor(n);
  const branch = n.children || selecting;
  const attrs = branch ? 'data-do="expand" aria-expanded="' + open + '"' : 'data-do="category"';
  return '<div class="branch">' + pickBox(members,labelOf(n)) + '<button ' + attrs +
    ' data-id="' + n.id + '">' + (branch ? ico("more") : "") + art(n) +
    "<span>" + esc(labelOf(n)) + "</span><small>" +
    (selecting || facets.size ? members.length : n.children?.length ?? members.length) + "</small></button></div>" +
    (branch ? '<div class="subcats" ' + (open ? "" : "hidden") + ">" +
      (open ? branchContent(n) : "") + "</div>" : "");
}
function showDirectory() {
  const box = $("#categories"),
    listing = $("#listing");
  listing.innerHTML = "";
  if (!state.feed) { box.innerHTML = disconnectedSource(); return; }
  if (!directory) {
    box.innerHTML =
      '<div class="empty box">' +
      ico("market") +
      "<h3>" +
      (loading ? L("正在读取分类…", "Loading categories…") : L("无法获取分类", "Categories unavailable")) +
      "</h3>" +
      (loading ? "" : btn("refresh", L("重试", "Retry"), "refresh", "soft")) +
      "</div>";
    return;
  }
  const query = ($("#filter").value || "").trim();
  const n = directory.allNodes.get(selectedPath);
  const nodes = n?.children || directory.roots;
  const [a, b, c] = directory.counts;
  const crumb =
    n && !query
      ? '<nav class="crumbs">' +
        btn("category", L("全部分类", "All categories")) +
        n.line.map((p) => ico("more") + btn("category", labelOf(p), "", "", p.id)).join("") +
        "</nav>"+guideButton(n)
      : "";
  const note = offline
    ? '<p class="cached">' + L("正在显示缓存分类", "Showing cached categories") + "</p>"
    : "";
  if (n && !n.children && !query) {
    if (facets.size || pluginsFor(n).length || loading || marketError) {
      box.innerHTML = note + crumb + productCards(pluginsFor(n));
      return;
    }
    box.innerHTML =
      note +
      crumb +
      '<div class="empty box leaf">' +
      art(n) +
      "<h3>" +
      esc(labelOf(n)) +
      "</h3><p>" +
      L("该分类暂无插件", "No plugins in this category") +
      "</p>" +
      btn("category", L("返回上级", "Back"), "", "soft", n.line[1].id) +
      "</div>";
    return;
  }
  const results = (query ? categoryMatches(query) : nodes).filter(visibleCategory);
  if (facets.size && !results.length) {
    box.innerHTML=note+crumb+productCards(query ? matchingPlugins(query) : []);
    return;
  }
  const title = query
    ? L("匹配的分类", "Matching categories")
    : n
      ? L("下级分类", "Subcategories")
      : L("全部分类", "All categories");
  const count =
    query || n || facets.size
      ? results.length
      : L(
          a + " 个一级 · " + b + " 个二级 · " + c + " 个三级",
          a + " groups · " + b + " subgroups · " + c + " topics",
        );
  let content;
  if (query)
    content = results.length
      ? categoryLinks(results, true)
      : L("<p>没有匹配的分类</p>", "<p>No matching categories</p>");
  else if (state.categoryView === "list") {
    content =
      '<div class="directory">' +
      results.map((p) => "<section>" + treeRow(p) + "</section>").join("") +
      "</div>";
  } else
    content =
      '<div class="shelves">' +
      results
        .map(
          (p) =>
            '<div class="choice">' + pickBox(pluginsFor(p),labelOf(p)) + '<button data-do="category" style="--ink:' +
            p.ink +
            '" data-id="' +
            p.id +
            '">' +
            art(p) +
            "<span>" +
            esc(labelOf(p)) +
            "</span><small>" +
            childrenCount(p) +
            "</small></button></div>",
        )
        .join("") +
      "</div>";
  box.innerHTML =
    note +
    (n || query ? crumb : guideButton()) +
    '<div class="categoryTitle"><h3>' +
    title +
    "</h3><small>" +
    count +
    "</small></div>" +
    content + (query ? productCards(matchingPlugins(query), true) : "");
}
function openCategory(id) {
  selectedPath = id;
  if (!["categories","browse"].includes(tab)) {
    selecting = false;
    chosen.clear();
  }
  tab = "categories";
  filters.delete(tab);
  navigate("market");
}
