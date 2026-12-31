function developmentPrompt(node) {
  const request = node ? L("我需要开发「"+pathOf(node)+"」目录下的插件（分类 ID："+node.id+"）。具体需求：",
    "I need a plugin in "+pathOf(node)+" (category ID: "+node.id+"). Details: ") : "";
  const guide = "https://raw.githubusercontent.com/liusuo135/LingLong-Calc/rebuild/AI-PROMPT.md";
  return L(
    `请为玲珑计算器开发一个插件。先完整阅读官方开发规范：
${guide}

如无法读取开发规范，请向我索取文件，禁止自行猜测接口。

根据需求从 market/categories.json 选择完整的三级分类，只声明必要能力。使用宿主的语言和主题，适配手机和桌面。交付单个 .llcalc 文件，采用标准 ZIP，根目录包含 manifest.json 和 index.html。

按 validator/README.md 运行官方测试器，修复错误后复测，附上真实测试结果。无法执行时明确标注未验证。

我的需求：
${request}`,
    `Develop a plugin for LingLong Calc. Read the complete official guide first:
${guide}

If you cannot read the guide, ask me for the file. Do not guess the APIs.

Choose a third-level category from market/categories.json and declare only necessary capabilities. Follow the host language and theme, supporting mobile and desktop. Deliver one .llcalc file, a standard ZIP with manifest.json and index.html at its root.

Run the official validator per validator/README.md, fix failures, retest and include actual results. Mark the plugin unverified if you cannot run it.

My requirements:
${request}`);
}

const panels = () => [
  ["look", L("外观", "Appearance"), "sun"],
  ["desk", L("工作区", "Workspace"), "panel"],
  ["plugins", L("插件管理", "Plugins"), "market"],
  ["develop", L("用 AI 开发插件", "AI plugin builder"), "spark"],
  ["backup", L("备份与恢复","Backup & restore"), "backup"],
  ["app", L("应用", "App"), "system"],
  ["about", L("关于", "About"), "cube"],
];

function toggleRow(id, label) {
  return (
    '<label class="prefRow">' +
    label +
    '<input type="checkbox" role="switch" id="' +
    id +
    '" ' +
    (state[id] ? "checked" : "") +
    "></label>"
  );
}
function settings(key = "look") {
  const menu = panels()
    .map(([k, n, i]) => btn("panel", n, i, "nav" + (key === k ? " on" : ""), k))
    .join("");
  const options = (key, rows) =>
    '<select id="' +
    key +
    '">' +
    rows
      .map(
        ([v, n]) =>
          '<option value="' + v + '" ' + (state[key] === v ? "selected" : "") + ">" + n + "</option>",
      )
      .join("") +
    "</select>";
  const blocks = {
    look:
      '<div class="previews modes">' +
      modes()
        .map(
          ([k, i, n]) =>
            '<button data-do="theme" data-id="' +
            k +
            '"><span class="mini ' +
            k +
            '"><i></i><i></i></span>' +
            "<span>" +
            ico(i) +
            n +
            "</span></button>",
        )
        .join("") +
      "</div>" +
      L(
        '<div class="prefBox"><label class="prefRow">界面密度',
        '<div class="prefBox"><label class="prefRow">Density',
      ) +
      options("density", [
        ["normal", L("标准", "Standard")],
        ["compact", L("紧凑", "Compact")],
      ]) +
      '</label><label class="prefRow">' +
      L("语言", "Language") +
      options("language", [
        ["system", L("跟随系统", "System")],
        ["zh", "简体中文"],
        ["en", "English"],
      ]) +
      "</label>" +
      toggleRow("startupMotion", L("启动动画", "Startup animation")) +
      '</div><div class="mobilePrefs prefBox">' +
      menu +
      "</div>",
    desk:
      '<div class="prefBox">' +
      '<label class="prefRow">' + L("已安装分类", "Group plugins") +
      options("grouping", [
        ["auto", L("自动", "Auto")], ["0", L("平铺", "Flat")],
        ["1", L("一级", "1 level")], ["2", L("二级", "2 levels")], ["3", L("三级", "3 levels")],
      ]) + "</label></div>" +
      L("<p>侧栏按已启用插件数自动分组。10 个以内平铺，11–50 个显示一级，51–150 个显示二级，151 个起显示三级。</p>",
        "<p>Auto groups enabled plugins in the sidebar. Up to 10 stay flat, 11–50 use one level, 51–150 use two, and 151 or more use three.</p>") +
      '<div class="prefBox">' +
      toggleRow("resume", L("恢复标签页", "Restore tabs")) +
      "</div>" +
      L(
        "<p>恢复基础计算器和已启用插件的标签、顺序及当前标签，不保存输入。</p>",
        "<p>Restore calculator and enabled plugin tabs, order and active tab. Inputs are not saved.</p>",
      ),
    plugins:
      '<div class="prefBox">' +
      toggleRow("auto", L("自动安装同源更新", "Auto-update from the same source")) +
      btn("market", L("插件市场", "Marketplace"), "market", "nav") +
      "</div><p>" + catalogName() + "</p>" +
      '<label for="feed">'+L("市场来源","Catalog source")+'</label>'+
      '<input type="url" id="feed" spellcheck="false" autocomplete="off" placeholder="https://…/market/index.json" value="'+
      esc(state.feed ? state.feed+"index.json" : "")+'">'+
      '<div class="bar">'+btn("officialFeed",L("恢复官方源","Official source"),"","soft")+
      btn("clearFeed",L("清空","Clear"),"","soft")+
      btn("saveFeed",L("保存来源","Save source"),"","primary")+'</div>'+
      L("<p>填写可信的 HTTPS 市场目录或 index.json 地址。留空保存可断开连接，保留已安装插件。</p>",
        "<p>Use a trusted HTTPS directory or index.json URL. Save a blank address to disconnect and keep installed plugins.</p>"),
    develop:
      "<p>"+L("复制提示词发给 AI，在末尾补充你想做的功能。","Copy the prompt into your AI chat and append the features you want.")+"</p>"+
      '<textarea id="aiGuide" readonly spellcheck="false" aria-label="'+L("通用提示词","General prompt")+'">'+
      esc(developmentPrompt())+"</textarea>"+btn("copyGuide",L("复制提示词","Copy prompt"),"copy","primary"),
    backup: backupPanel(),
    app:
      (pwaInfo() ||
        L(
          "<p>下载版可以离线打开。添加到主屏幕请使用在线版。</p>",
          "<p>Downloaded files work offline. Use the online app to add it to your home screen.</p>",
        )) +
      "<p>" +
      L("当前版本 ", "Version ") +
      version +
      "</p>",
    about:
      '<div class="identity"><button class="aboutLogo" aria-label="LingLong Calc">' +
      startupLogo() + "</button>" +
      L(
        "<h2>LingLong Calc</h2><p>小小计算器，计算万物。<br>Small Calculator. Calculate Everything.</p>",
        "<h2>LingLong Calc</h2><p>Small Calculator. Calculate Everything.</p>",
      ) +
      L(
        "<small>OPEN SOURCE · LOCAL FIRST · MODULAR</small><p>" +
          version +
          " · Designed by 玲珑工坊</p></div>",
        "<small>OPEN SOURCE · LOCAL FIRST · MODULAR</small><p>" +
          version +
          " · Designed by LingLong Studio</p></div>",
      ) +
      '<div class="prefBox"><a href="' +
      project +
      L(
        '" target="_blank" rel="noopener">GitHub 仓库 ↗</a>',
        '" target="_blank" rel="noopener">GitHub repository ↗</a>',
      ) +
      btn("license", L("开源与商业授权", "License and commercial use"), "", "nav") +
      '<a href="' +
      project +
      L(
        '/issues" target="_blank" rel="noopener">意见反馈 ↗</a></div>',
        '/issues" target="_blank" rel="noopener">Feedback ↗</a></div>',
      ),
  };
  pop(
    L("设置", "Settings"),
    '<div class="prefs"><nav>' +
      menu +
      "</nav><section>" +
      (key === "look" ? "" : btn("panel", L("返回设置", "Back to settings"), "panel", "backPref", "look")) +
      "<h3>" +
      panels().find((p) => p[0] === key)[1] +
      "</h3>" +
      blocks[key] +
      "</section></div>",
  );
  theme();
  if (key === "about") {
    let taps = 0, last = 0;
    dialog.querySelector(".aboutLogo").onclick = () => {
      const now = performance.now();
      taps = now - last > 900 ? 1 : taps + 1;
      last = now;
      if (taps !== 5) return;
      taps = 0;
      const preview = document.createElement("dialog");
      preview.className = "logoPreview";
      preview.setAttribute("aria-label", L("动画欣赏模式", "Animation preview"));
      preview.innerHTML = '<button class="pluginLoading">' + startupLogo() +
        '<strong>LingLong Calc</strong><span>' + L("轻触任意位置退出", "Tap anywhere to exit") + "</span></button>";
      preview.onclick = () => preview.close();
      preview.onclose = () => preview.remove();
      document.body.append(preview);
      preview.showModal();
    };
  }
  dialog.dataset.panel = key;
  dialog.scrollTop = 0;
}

function disconnectedSource() {
  return '<div class="empty box"><p>'+catalogName()+'</p>'+
    btn("panel",L("设置市场来源","Configure source"),"","soft","plugins")+'</div>';
}
function saveFeed() {
  const input = $("#feed");
  const value = sourceBase(input.value);
  if (value === null) {
    input.setCustomValidity(L("请输入有效的 HTTPS 目录或 index.json 地址，不含账号、参数或片段。",
      "Enter an HTTPS directory or index.json URL without credentials, query or fragment."));
    return input.reportValidity();
  }
  if (processing) return toast(L("请等待安装队列完成","Wait for installations to finish"));
  if (value !== state.feed) {
    catalogRequest?.abort();
    catalogRequest = null;
    state.feed = value;
    save();
    loading = marketError = offline = selecting = false;
    marketItems = [];
    marketBadges=null;
    facets.clear();
    sourceFilter = "";
    directory = cachedDirectory();
    lastSync = 0;
    selectedPath = "";
    for (const group of [chosen,expanded,filters,jobs]) group.clear();
    sidebar();
    if (route === "market") market();
  }
  settings("plugins");
  toast(value ? L("市场来源已保存","Source saved") : catalogName());
}
