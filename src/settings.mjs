function dataAction(action,icon,title,description){
  return '<button class="nav dataAction" data-do="'+action+'">'+ico(icon)+
    '<span>'+esc(title)+'<small>'+esc(description)+'</small></span></button>';
}
const panels = () => [
  ["look",L("外观","Appearance"),"sun"], ["desk",L("工作区","Workspace"),"panel"], ["plugins",L("插件管理","Plugins"),"market"],
  ["files",L("数据管理","Data"),"folder"], ["app",L("应用","App"),"system"], ["ai",L("AI 开发","AI developer"),"code"], ["about",L("关于","About"),"cube"],
];

function toggleRow(id,label) {
  return '<label class="prefRow">' + label + '<input type="checkbox" role="switch" id="' +
    id + '" ' + (state[id] ? "checked" : "") + "></label>";
}
function settings(note = "", key = note ? "plugins" : "look") {
  const menu = panels().map(([k,n,i]) =>
    btn("panel",n,i,"nav"+(key===k?" on":""),k)).join("");
  const options = (key, rows) => '<select id="'+key+'">' + rows.map(([v,n]) =>
    '<option value="'+v+'" '+(state[key]===v?"selected":"")+">"+n+"</option>").join("")+"</select>";
  const blocks = {
    look: '<div class="previews modes">' + modes().map(([k,i,n]) =>
      '<button data-do="theme" data-id="'+k+'"><span class="mini '+k+'"><i></i><i></i></span>' +
      '<span>'+ico(i)+n+'</span></button>').join("") + '</div>' +
      L('<div class="prefBox"><label class="prefRow">界面密度','<div class="prefBox"><label class="prefRow">Density')+options("density",[["normal",L("标准","Standard")],["compact",L("紧凑","Compact")]])+
       '</label><label class="prefRow">'+L("语言","Language")+options("language",[["system",L("跟随系统","System")],["zh","简体中文"],["en","English"]])+'</label>'+toggleRow('startupMotion',L('启动动画','Startup animation'))+'</div><div class="mobilePrefs prefBox">'+menu+'</div>',
    desk: L('<div class="prefBox"><label class="prefRow">已安装分类','<div class="prefBox"><label class="prefRow">Group plugins')+
      options("grouping",[["auto",L("自动","Auto")],["0",L("平铺","Flat")],["1",L("一级","1 level")],["2",L("二级","2 levels")],["3",L("三级","3 levels")]]) +
      '</label>'+toggleRow("resume",L("恢复标签页和输入","Restore tabs and inputs"))+
      L('</div><p>仅保存在此浏览器，不随备份导出。开启后将取消启动收藏夹。</p>','</div><p>Only on this device. Excluded from backups. Enabling this clears the startup folder.</p>'),
    plugins: '<div class="prefBox">' + toggleRow("daily",L("每天检查更新","Check daily")) +
      toggleRow("auto",L("自动安装同源更新","Auto-update from the same source")) +
      btn("source",L("市场来源","Catalog source"),"settings","nav") + '</div><p>' +
      esc(note || (state.feed ? L("当前来源 · ","Source · ") + new URL(state.feed).hostname : L("暂未连接插件市场","No catalog connected"))) +
      L("</p><p>已连接时自动刷新目录。每日检查按设置安装更新。本地导入在侧栏。</p>",
        "</p><p>Connected catalogs refresh automatically. Daily checks follow your update settings. Import local files from the sidebar.</p>"),
    files: '<div class="prefBox">' +
      dataAction("backup","fileExport",L("导出备份 · JSON","Export backup · JSON"),
        L("保存已安装插件、收藏夹、星标和偏好设置，方便换设备时恢复。","Save installed plugins, folders, stars and preferences for migration.")) +
      dataAction("choose","fileImport",L("导入插件、收藏夹或备份","Import files"),
        L("选择插件 .llcalc、收藏夹 .llfolder 或备份 .json，核对后再导入。","Review a plugin (.llcalc), folder (.llfolder) or backup (.json) before importing.")) +
      dataAction("folder","folderOpen",L("批量导入或导出插件","Import or export plugins in bulk"),
        window.showDirectoryPicker?L("从文件夹读取 .llcalc，或将每个已安装插件分别保存为文件。","Read .llcalc files from a folder or save each installed plugin separately."):
        L("当前浏览器不支持文件夹读写。可用上方的导入或备份功能。","Folder access unavailable. Use file import or backup above.")) +
      dataAction("portable","cube",L("导出便携版 · HTML","Export portable app · HTML"),
        L("将计算器和备份内容打包成一个网页，可离线打开。修改后需重新导出。","Save the app and backup in one offline page. Export again to keep changes.")) +
      L('</div><p>已安装 ','</div><p>Installed ')+Object.keys(state.installed).length+L(' 个插件 · 插件包共 ',' plugins · Package size ')+
      (Object.values(state.installed).reduce((n,p)=>n+bytes(p),0)/1024).toFixed(1)+
      L(' KB</p><p>备份和便携版均不含计算历史、工作区输入或市场地址。清理网站数据前请先备份。</p>',' KB</p><p>Backups and portable copies exclude history, inputs and catalog URLs. Back up before clearing site data.</p>'),
    app: (pwaInfo() || L("<p>下载版可以离线打开。添加到主屏幕请使用在线版。</p>","<p>Downloaded files work offline. Use the online app to add it to your home screen.</p>")) +
      L('<p>当前版本 v0.1.12</p><a href="'+onlineHome+'" target="_blank" rel="noopener">打开最新在线版 ↗</a>','<p>Version v0.1.12</p><a href="'+onlineHome+'" target="_blank" rel="noopener">Open latest online version ↗</a>'),
    ai:key==="ai"?developerPanel():"",
    about: '<div class="identity"><div class="logo">'+"<i></i>".repeat(9) +
      L('</div><h2>LingLong Calc</h2><p>小小计算器，计算万物。<br>Small Calculator. Calculate Everything.</p>','</div><h2>LingLong Calc</h2><p>Small Calculator. Calculate Everything.</p>') +
      L('<small>OPEN SOURCE · LOCAL FIRST · MODULAR</small><p>v0.1.12 · Designed by 玲珑工坊</p></div>','<small>OPEN SOURCE · LOCAL FIRST · MODULAR</small><p>v0.1.12 · Designed by LingLong Studio</p></div>') +
      '<div class="prefBox"><a href="'+project+L('" target="_blank" rel="noopener">GitHub 仓库 ↗</a>','" target="_blank" rel="noopener">GitHub repository ↗</a>') +
      btn("license",L("开源与商业授权","License and commercial use"),"","nav")+'<a href="'+project+L('/issues" target="_blank" rel="noopener">意见反馈 ↗</a></div>','/issues" target="_blank" rel="noopener">Feedback ↗</a></div>'),
  };
  pop(L("设置","Settings"),'<div class="prefs"><nav>'+menu+'</nav><section>'+
    (key==="look"?"":btn("panel",L("返回设置","Back to settings"),"panel","backPref","look"))+
    "<h3>"+panels().find(p=>p[0]===key)[1]+"</h3>"+blocks[key]+"</section></div>");
  theme();
  dialog.scrollTop = 0;
  if(key==="ai") startDeveloper();
}
function sourcePanel() {
  pop(L("市场来源","Catalog source"),L('<p>使用可信的 HTTPS 索引。留空可断开连接，已安装的插件会保留。</p>','<p>Enter a trusted HTTPS index. Leave blank to disconnect and keep installed plugins.</p>') +
    L('<input id="feed" aria-label="市场地址" placeholder="https://…/index.json" value="','<input id="feed" aria-label="Index URL" placeholder="https://…/index.json" value="')+esc(state.feed)+'">' +
    '<div class="bar sources">'+btn("pickSource","GitHub","","soft","github")+
    btn("pickSource",L("清空","Clear"),"","soft","none")+
    '</div>'+btn("saveSettings",L("保存来源","Save source"),"","primary"));
}
