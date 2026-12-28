const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const page = $("#page"),
  dialog = $("dialog"),
  calc = new Calculator();
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const shapes = {
  fileExport: "M18 9V8l-6-6H5a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1M12 2v6h6M10 14h12m-4-4 4 4-4 4",
  fileImport: "M6 9V4a2 2 0 0 1 2-2h7l6 6v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-1M15 2v6h6M2 14h12m-4-4 4 4-4 4",
  queue:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  world:"M12 2a10 10 0 1 0 .01 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  code:"M7 6l-6 6 6 6M17 6l6 6-6 6M14 3l-4 18",
  folder: "M3 6V4h7l2 3h9v13H3Z",
  folderOpen: "M3 18V5h7l2 3h9v2M3 20l3-9h16l-3 9Z",
  play: "M7 4v16l13-8Z",
  up: "M6 14l6-6 6 6",
  down: "M6 10l6 6 6-6",
  list: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  panel: "M3 5Q3 3 5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19ZM9 3V21",
  calc: "M5 4Q5 2 7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20ZM8.5 7H15.5M9 11.5h.1m2.9 0h.1m2.9 0h.1M9 15h.1m2.9 0h.1m2.9 0v3.5M9 18.5h.1m2.9 0h.1",
  star: "M12 2L15 8.4L22 9.3L17 14.3L18.2 21.5L12 18L5.8 21.5L7 14.3L2 9.3L9 8.4Z",
  history: "M3 4v6h6M3.6 9a9 9 0 1 1 .5 7M12 7v5l3 2",
  recent: "M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 0 1 19 0M12 6v6l4 2",
  market: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17.5h7M17.5 14v7",
  search: "M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15l6 6",
  settings:
    "M10 2h4l.6 2.6 2 .9L19 4.3l2.6 3.9-1.9 2 .1 3.2 1.8 2-2.5 4-2.7-1.1-1.9 1L14 22h-4l-.7-2.7-2-.9L5 19.6l-2.6-4 1.9-2v-3.3l-1.9-2 2.5-4 2.6 1.2 2-1ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0",
  system: "M3 4h18v13H3zM12 17v4M8 21h8",
  moon: "M21 14A9.4 9.4 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  back: "M2 12l6-8h14v16H8ZM11 9l6 6m0-6-6 6",
  close: "M5 5l14 14M19 5L5 19",
  dots: "M5 12h.1M12 12h.1M19 12h.1",
  more: "M9 5l7 7-7 7",
  plus: "M12 4v16M4 12h16",
  percent:
    "M4 20 20 4M10 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  triangle: "M3 20V4l18 16ZM3 15h5v5",
  chart: "M4 20v-7m7 7V9m7 11v-6M3 9l7-6 6 5 5-5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  tree: "M4 3v15h5M4 7h5M12 4h9v6h-9zM12 15h9v6h-9z",
  cube: "M2 7l10-5 10 5v10l-10 5-10-5ZM2 7l10 5 10-5M12 12v10",
  document: "M5 2h9l5 5v15H5ZM14 2v6h5M8 12h8M8 16h8",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7Z",
  circle: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 12h10",
  coin: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 8l4 4 4-4m-4 4v6m-4-4h8",
};
function ico(k) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    shapes[k] +
    '"/></svg>'
  );
}
function btn(action, label, icon = "", cls = "", id = "") {
  return (
    '<button class="' +
    cls +
    '" data-do="' +
    action +
    '" data-id="' +
    esc(id) +
    '">' +
    (icon ? ico(icon) : "") +
    esc(label) +
    "</button>"
  );
}
function iconBtn(a, i, label, id = "", cls = "") {
  return (
    '<button class="icon ' +
    cls +
    '" data-do="' +
    a +
    '" data-id="' +
    esc(id) +
    '" title="' +
    esc(label) +
    '" aria-label="' +
    esc(label) +
    '">' +
    ico(i) +
    "</button>"
  );
}
let timer;
function toast(msg) {
  clearTimeout(timer);
  $("#toast").textContent = msg;
  timer = setTimeout(() => ($("#toast").textContent = ""), 2800);
}
function pop(title, html) {
  dialog.innerHTML =
    '<div class="row"><h2>' +
    esc(title) +
    "</h2>" +
    iconBtn("close", "close", L("关闭","Close")) +
    "</div>" +
    html;
  if (!dialog.open) dialog.showModal();
}
const mobile = matchMedia("(max-width: 760px)");
let route = "home",
  active = null;
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const modes = () => [
  ["light", "sun", L("浅色","Light")],
  ["dark", "moon", L("深色","Dark")],
  ["system", "system", L("跟随系统","System")],
];
function themeControls() {
  return L('<div class="modes" role="group" aria-label="外观">','<div class="modes" role="group" aria-label="Appearance">') +
    modes().map(([id, icon, label]) =>
      iconBtn("theme", icon, label, id)).join("") + "</div>";
}
function theme() {
  if (!modes().some(([id]) => id === state.theme)) state.theme = "system";
  document.documentElement.dataset.density = state.density;
  document.documentElement.dataset.theme = state.theme === "system"
    ? (darkScheme.matches ? "dark" : "light")
    : state.theme;
  $("#shell").classList.toggle("fold", state.fold);
  all(".modes button").forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.id === state.theme));
}
darkScheme.addEventListener("change", theme);
function home() {
  head(L("基础计算器","Calculator"), iconBtn("history", "history", L("计算历史","History")));
  page.innerHTML =
    '<div class="pad"><div class="display"><div id="expression"></div><output aria-live="polite"></output></div><div class="edit">' +
    iconBtn("copy", "copy", L("复制结果","Copy result")) +
    iconBtn("back", "back", L("退格","Backspace")) +
    '</div><div class="keys">' +
    [
      "AC",
      "±",
      "%",
      "÷",
      "7",
      "8",
      "9",
      "×",
      "4",
      "5",
      "6",
      "−",
      "1",
      "2",
      "3",
      "+",
      "0",
      "00",
      ".",
      "=",
    ]
      .map((k, i) =>
        btn(
          "key",
          k,
          "",
          k === "=" ? "equal" : i % 4 === 3 ? "op" : i < 3 ? "aux" : "",
          k,
        ),
      )
      .join("") +
    "</div></div>";
  display();
}
function display() {
  const out = $("output");
  $("#expression").textContent = calc.op
    ? calc.left + " " + calc.op
    : calc.equation;
  const str = calc.value.replace(/^(\-?\d+)(?!.*e)/, (n) =>
    n.replace(/\B(?=(\d{3})+(?!\d))/g, ","),
  );
  out.textContent = str==="错误" ? L(str,"Error") : str;
  out.style.fontSize = "";
  if (out.clientWidth && out.scrollWidth > out.clientWidth)
    out.style.fontSize =
      Math.floor(
        ((parseFloat(getComputedStyle(out).fontSize) * out.clientWidth) /
          out.scrollWidth) *
          0.98,
      ) + "px";
}
function press(k) {
  // A calculator keystroke returns focus from the last menu trigger.
  if(document.activeElement.matches("button:not([data-do=key])")) {
    $("output").tabIndex=-1;
    $("output").focus({preventScroll:true});
  }
  const line = calc.press(k);
  if (line) {
    state.history = [line, ...state.history].slice(0, 50);
    save();
  }
  display();
  const key = all(".keys button").find((b) => b.dataset.id === k);
  if (key)
    key.animate([{ transform: "scale(.96)" }, { transform: "none" }], 120);
}
function historyList() {
  pop(
    L("计算历史","History"),
    state.history.length
      ? state.history
          .map((line, i) => btn("reuse", line, "", "nav", i))
          .join("") + btn("clear", L("清空历史","Clear history"), "", "soft")
      : L("<p>完成一次计算后，结果会显示在这里。</p>","<p>Results will appear here after a calculation.</p>"),
  );
}

function playStartup(){
  if(!state.startupMotion || matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const splash=document.createElement("div");
  splash.id="calcIntro";
  splash.setAttribute("aria-hidden","true");
  splash.innerHTML='<div class="logo">'+"<i></i>".repeat(9)+'</div><strong>LingLong Calc</strong><span>'+
    L("小小计算器，计算万物。","Small Calculator. Calculate Everything.")+'</span>';
  const events=new AbortController();
  const timer=setTimeout(dismiss,3400);
  function dismiss(){
    clearTimeout(timer);
    events.abort();
    splash.remove();
  }
  for(const type of ["pointerdown","keydown","wheel","pagehide"])
    window.addEventListener(type,dismiss,{capture:true,passive:true,signal:events.signal});
  splash.onanimationend=e=>{if(e.target===splash)dismiss();};
  document.body.append(splash);
}
