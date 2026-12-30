const panels = () => [
  ["look", L("外观", "Appearance"), "sun"],
  ["desk", L("工作区", "Workspace"), "panel"],
  ["plugins", L("插件管理", "Plugins"), "market"],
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
      "</div><p>" +
      catalogName() +
      "</p>",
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
      '<div class="identity"><div class="logo">' +
      "<i></i>".repeat(9) +
      L(
        "</div><h2>LingLong Calc</h2><p>小小计算器，计算万物。<br>Small Calculator. Calculate Everything.</p>",
        "</div><h2>LingLong Calc</h2><p>Small Calculator. Calculate Everything.</p>",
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
  dialog.scrollTop = 0;
}
