let installPrompt;
function pwaInfo() {
  if (location.protocol === "file:") return "";
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  return (
    L("<h3>主屏幕应用</h3><small>", "<h3>Home screen</h3><small>") +
    (standalone
      ? L("正在独立窗口运行。", "Running standalone.")
      : L(
          "iPhone 请在 Safari 中打开，点分享 → 添加到主屏幕。",
          "On iPhone open Safari, tap Share → Add to Home Screen.",
        )) +
    '<br><span id="cacheStatus">' +
    offlineNote() +
    "</span></small>" +
    (installPrompt && !standalone ? btn("installApp", L("安装应用", "Install app"), "", "nav") : "")
  );
}
let offlineNote = () => L("正在准备离线界面。", "Preparing offline access.");
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installPrompt = e;
});
function setupPWA() {
  const preview = /\/rebuild\/(index\.html)?$/.test(location.pathname);
  if (location.protocol === "file:" || (!preview && !location.pathname.endsWith("/dist/LingLong-Calc.html"))) return;
  if (!preview) for (const [rel, href] of [
    ["manifest", "../manifest.webmanifest"],
    ["apple-touch-icon", "../icon-180.png"],
  ]) {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    document.head.append(link);
  }
  const status = (msg) => {
    offlineNote = msg;
    if ($("#cacheStatus")) $("#cacheStatus").textContent = msg();
  };
  if (!navigator.serviceWorker)
    return status(() => L("当前环境不支持离线启动。", "Offline launch unavailable."));
  navigator.serviceWorker
    .register(preview ? "./sw.js" : "../sw.js", { updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then(() =>
      status(() =>
        L(
          "离线启动已就绪。联网打开时优先加载新版。",
          "Offline ready. Checks for the latest version when online.",
        ),
      ),
    )
    .catch(() =>
      status(() =>
        L("离线缓存暂不可用，请检查网络后刷新。", "Offline cache unavailable. Reconnect and refresh."),
      ),
    );
}
