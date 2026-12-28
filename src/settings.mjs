const panels = [
  ["look","外观","sun"], ["desk","工作区","panel"], ["plugins","插件管理","market"],
  ["files","数据管理","folder"], ["app","应用","system"], ["about","关于","cube"],
];
const project = "https://github.com/liusuo135/LingLong-Calc";
function toggleRow(id,label) {
  return '<label class="prefRow">' + label + '<input type="checkbox" role="switch" id="' +
    id + '" ' + (state[id] ? "checked" : "") + "></label>";
}
function settings(note = "", key = note ? "plugins" : "look") {
  const menu = panels.map(([k,n,i]) =>
    btn("panel",n,i,"nav"+(key===k?" on":""),k)).join("");
  const options = (key, rows) => '<select id="'+key+'">' + rows.map(([v,n]) =>
    '<option value="'+v+'" '+(state[key]===v?"selected":"")+">"+n+"</option>").join("")+"</select>";
  const blocks = {
    look: '<div class="previews modes">' + modes.map(([k,i,n]) =>
      '<button data-do="theme" data-id="'+k+'"><span class="mini '+k+'"><i></i><i></i></span>' +
      '<span>'+ico(i)+n+'</span></button>').join("") + '</div>' +
      '<div class="prefBox"><label class="prefRow">界面密度'+options("density",[["normal","标准"],["compact","紧凑"]])+
      '</label></div><div class="mobilePrefs prefBox">'+menu+'</div>',
    desk: '<div class="prefBox"><label class="prefRow">已安装分类'+
      options("grouping",[["auto","自动"],["0","平铺"],["1","一级"],["2","二级"]]) +
      '</label>'+toggleRow("resume","恢复标签页和输入")+
      '</div><p>仅保存在此浏览器，不随备份导出。开启后将取消启动收藏夹。</p>',
    plugins: '<div class="prefBox">' + toggleRow("daily","每天检查更新") +
      toggleRow("auto","自动安装同源更新") +
      btn("source","市场来源","settings","nav") + '</div><p>' +
      esc(note || (state.feed ? "当前来源 · " + new URL(state.feed).hostname : "暂未连接插件市场")) +
      "</p>" + btn("choose","从本地安装","plus","soft"),
    files: '<div class="prefBox">' +
      btn("backup","导出备份","down","nav") + btn("choose","导入文件","up","nav") +
      btn("folder","插件文件夹","folder","nav") + btn("portable","导出便携版 HTML","cube","nav") +
      '</div><p>已安装 '+Object.keys(state.installed).length+' 个插件 · 插件包共 '+
      (Object.values(state.installed).reduce((n,p)=>n+bytes(p),0)/1024).toFixed(1)+
      ' KB</p><p>清理网站数据可能导致本地数据丢失。备份包含插件、收藏夹和显示偏好，不含历史、工作区输入或市场地址。</p>',
    app: (pwaInfo() || "<p>下载版可以离线打开。添加到主屏幕请使用在线版。</p>") +
      '<p>当前版本 v0.1.5</p><a href="https://liusuo135.github.io/LingLong-Calc/" target="_blank" rel="noopener">打开最新在线版 ↗</a>',
    about: '<div class="identity"><div class="logo">'+"<i></i>".repeat(9) +
      '</div><h2>LingLong Calc</h2><p>小小计算器，计算万物。<br>Small Calculator. Calculate Everything.</p>' +
      '<small>OPEN SOURCE · LOCAL FIRST · MODULAR</small><p>v0.1.5 · Designed by 玲珑工坊</p></div>' +
      '<div class="prefBox"><a href="'+project+'" target="_blank" rel="noopener">GitHub 仓库 ↗</a>' +
      btn("license","开源与商业授权","","nav")+'<a href="'+project+'/issues" target="_blank" rel="noopener">意见反馈 ↗</a></div>',
  };
  pop("设置",'<div class="prefs"><nav>'+menu+'</nav><section>'+
    (key==="look"?"":btn("panel","返回设置","panel","backPref","look"))+
    "<h3>"+panels.find(p=>p[0]===key)[1]+"</h3>"+blocks[key]+"</section></div>");
  theme();
  dialog.scrollTop = 0;
}
function sourcePanel() {
  pop("市场来源",'<p>使用可信的 HTTPS 索引。留空可断开连接，已安装的插件会保留。</p>' +
    '<input id="feed" aria-label="市场地址" placeholder="https://…/index.json" value="'+esc(state.feed)+'">' +
    '<div class="bar sources">'+btn("pickSource","GitHub","","soft","github")+
    (siteFeed()?btn("pickSource","本站","","soft","site"):"")+btn("pickSource","清空","","soft","none")+
    '</div>'+btn("saveSettings","保存来源","","primary"));
}
