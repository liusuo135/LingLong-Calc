let installPrompt;
function pwaInfo() {
  if (location.protocol === "file:") return "";
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return "<h3>主屏幕应用</h3><small>" +
    (standalone ? "正在独立窗口运行。" : "iPhone 请在 Safari 中打开，点分享 → 添加到主屏幕。") +
    '<br><span id="cacheStatus">' + offlineNote + "</span></small>" +
    (installPrompt && !standalone ? btn("installApp","安装应用","","nav") : "");
}
let offlineNote = "首次联网加载后可离线使用已安装的计算器。";
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installPrompt = e;
});
function setupPWA() {
  if (location.protocol === "file:" || portable || !location.pathname.endsWith("/dist/LingLong-Calc.html")) return;
  for (const [rel, href] of [["manifest","../manifest.webmanifest"],["apple-touch-icon","../icon-180.png"]]) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    document.head.append(link);
  }
  const status = msg => {
    offlineNote = msg;
    if ($("#cacheStatus")) $("#cacheStatus").textContent = msg;
  };
  if (!navigator.serviceWorker) return status("当前环境不支持离线启动。");
  navigator.serviceWorker.register("../sw.js",{updateViaCache:"none"})
    .then(() => navigator.serviceWorker.ready)
    .then(() => status("离线启动已就绪。联网打开时优先加载新版。"))
    .catch(() => status("离线缓存暂不可用，请检查网络后刷新。"));
}
