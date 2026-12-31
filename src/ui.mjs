const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const page = $("#page"),
  dialog = $("dialog");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const shapes = {
  translate:"M2 5h12M8 2v3M12 5c-1 6-5 10-10 13M5 9c1 3 3 5 6 7M12 22l5-13 5 13M14 18h6",
  backup:"M12 2v12m-4-4 4 4 4-4M3 14v6h18v-6",
  funnel: "M3 4h18l-7 8v6l-4 3v-9Z",
  spark: "M10 3Q11 12 19 13Q11 14 10 22Q9 14 2 13Q9 12 10 3ZM19 2V8M16 5H22",
  fileImport:
    "M6 9V4a2 2 0 0 1 2-2h7l6 6v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-1M15 2v6h6M2 14h12m-4-4 4 4-4 4",
  queue: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  folder: "M3 6V4h7l2 3h9v13H3Z",
  folderOpen: "M3 18V5h7l2 3h9v2M3 20l3-9h16l-3 9Z",
  up: "M6 14l6-6 6 6",
  down: "M6 10l6 6 6-6",
  list: "M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  panel: "M3 5Q3 3 5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19ZM9 3V21",
  calc: "M5 4Q5 2 7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20ZM8.5 7H15.5M9 11.5h.1m2.9 0h.1m2.9 0h.1M9 15h.1m2.9 0h.1m2.9 0v3.5M9 18.5h.1m2.9 0h.1",
  history: "M3 4v6h6M3.6 9a9 9 0 1 1 .5 7M12 7v5l3 2",
  refresh: "M21 3v6h-6M3 21v-6h6M20 9A8.5 8.5 0 0 0 4 8M4 15a8.5 8.5 0 0 0 16 1",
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
  star: "M12 2.5l3 6.2 6.8 1-4.9 4.8 1.15 6.8L12 18.1l-6.05 3.2 1.15-6.8-4.9-4.8 6.8-1Z",
  dots: "M5 12h.1M12 12h.1M19 12h.1",
  more: "M9 5l7 7-7 7",
  plus: "M12 4v16M4 12h16",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  cube: "M2 7l10-5 10 5v10l-10 5-10-5ZM2 7l10 5 10-5M12 12v10",
};
// Accept path data only. The host owns the SVG element and all its attributes.
function iconPath(d) {
  if (typeof d !== "string" || !/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(d)) return;
  if (CSS.supports('offset-path','path("M0 0L1 1")') && !CSS.supports('offset-path','path("'+d+'")')) return;
  return d;
}
function pluginIcon(p) {
  if (!p) return "calc";
  const category = directory?.allNodes.get(p.category);
  const d = iconPath(p.icon) || iconPath(category?.d) ||
    iconPath(p.categoryPath?.[2]?.d);
  const ink = category?.ink || p.categoryPath?.[2]?.ink;
  return d ? {d, ink} : "calc";
}
function tabIcon(t) {
  return pluginIcon(installed.get(t.packageId));
}
function ico(k) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + esc(typeof k === "string" ? shapes[k] : k.d) + '"/></svg>';
}
function btn(action, label, icon = "", cls = "", id = "", disabled = false) {
  return (
    "<button " +
    (disabled ? "disabled " : "") +
    'class="' +
    cls +
    '" data-do="' +
    action +
    '" data-id="' +
    esc(id) +
    '">' +
    (action === "openPackage" && !disabled && /^#[0-9a-f]{6}$/i.test(icon?.ink)
      ? art(icon) : icon ? ico(icon) : "") +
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
    iconBtn("close", "close", L("关闭", "Close")) +
    "</div>" +
    html;
  if (!dialog.open) dialog.showModal();
}
const mobile = matchMedia("(max-width: 760px)");
let route = "home";
const darkScheme = matchMedia("(prefers-color-scheme: dark)");
const modes = () => [
  ["light", "sun", L("浅色", "Light")],
  ["dark", "moon", L("深色", "Dark")],
  ["system", "system", L("跟随系统", "System")],
];
function themeControls() {
  return (
    L(
      '<div class="modes" role="group" aria-label="外观">',
      '<div class="modes" role="group" aria-label="Appearance">',
    ) +
    modes()
      .map(([id, icon, label]) => iconBtn("theme", icon, label, id))
      .join("") +
    "</div>"
  );
}
function theme() {
  if (!modes().some(([id]) => id === state.theme)) state.theme = "system";
  document.documentElement.dataset.density = state.density;
  document.documentElement.dataset.theme =
    state.theme === "system" ? (darkScheme.matches ? "dark" : "light") : state.theme;
  syncPlugins();
  $("#shell").classList.toggle("fold", state.fold);
  all(".modes button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.id === state.theme));
}
darkScheme.addEventListener("change", theme);
function home() {
  if (route === "plugin") return head(tabName(current));
  head(tabName(current), iconBtn("history", "history", L("计算历史", "History")));
  page.innerHTML =
    '<div class="pad"><div class="display"><div id="expression"></div><output aria-live="polite"></output></div><div class="edit">' +
    iconBtn("copy", "copy", L("复制结果", "Copy result")) +
    iconBtn("back", "back", L("退格", "Backspace")) +
    '</div><div class="keys">' +
    ["AC", "±", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", "00", ".", "="]
      .map((k, i) => btn("key", k, "", k === "=" ? "equal" : i % 4 === 3 ? "op" : i < 3 ? "aux" : "", k))
      .join("") +
    "</div></div>";
  display();
}
function startupLogo() {
  return '<span class="logo" aria-hidden="true">' + "<i></i>".repeat(9) + "</span>";
}
function playStartup() {
  if (!state.startupMotion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const splash = document.createElement("div");
  splash.id = "calcIntro";
  splash.setAttribute("aria-hidden", "true");
  splash.innerHTML =
    startupLogo() + "<strong>LingLong Calc</strong><span>" +
    L("小小计算器，计算万物。", "Small Calculator. Calculate Everything.") +
    "</span>";
  const events = new AbortController();
  const timer = setTimeout(dismiss, 3400);
  function dismiss() {
    clearTimeout(timer);
    events.abort();
    splash.remove();
  }
  for (const type of ["pointerdown", "keydown", "wheel", "pagehide"])
    window.addEventListener(type, dismiss, { capture: true, passive: true, signal: events.signal });
  splash.onanimationend = (e) => {
    if (e.target === splash) dismiss();
  };
  document.body.append(splash);
}

const historyRows = [];
function historyList() {
  pop(L("计算历史","History"), historyRows.length
    ? historyRows.map((row,i)=>btn("reuse",row.line,"","nav",i)).join("") +
      btn("clearHistory",L("清空历史","Clear history"),"","soft")
    : L("<p>暂无计算记录</p>", "<p>No calculations yet</p>"));
}
// Serialized into the sandbox too. Keep the renderer independent of host state.
function createNumberFlow() {
  let styled = false;
  const updates = new WeakMap();
  // Measure the number at its inherited size, after flex/grid has reserved the units.
  function fit(out) {
    const box = out.parentElement;
    if (!box || !box.isConnected) return;
    const css = getComputedStyle(box);
    const base = parseFloat(css.fontSize);
    const previous = parseFloat(out.style.fontSize) || base;
    const floor = Math.min(14,base);
    out.style.fontSize = "";
    const padding = parseFloat(css.paddingLeft)+parseFloat(css.paddingRight);
    const room = box.clientWidth-padding;
    if (room <= 0) return;
    const natural = out.offsetWidth;
    let size = base;
    if (natural > room) {
      size = Math.max(floor,Math.floor(base*(room-1)/natural));
      out.style.fontSize = size+"px";
      // Fixed letter spacing and pixel rounding need a final measured check.
      while (size > floor && out.offsetWidth > room) {
        size = Math.max(floor,size-1);
        out.style.fontSize = size+"px";
      }
    }
    const scroll = out.offsetWidth > room;
    box.classList.toggle("ll-scroll-number",scroll);
    if (!scroll && box.scrollLeft) box.scrollLeft = 0;
    if (size > previous && out.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      out.animate([{transform:"scale("+previous/size+")"},{transform:"none"}],
        {duration:160,easing:"ease-out"});
    }
  }
  function watchSize(box,out) {
    if (getComputedStyle(box).display === "inline") box.style.display = "inline-block";
    box.classList.add("ll-number-box");
    if (!window.ResizeObserver) return;
    let pending = 0;
    const observer = new ResizeObserver(()=>{
      if (out.parentElement !== box) return observer.disconnect();
      if (!pending) pending = requestAnimationFrame(()=>{
        pending = 0;
        if (out.parentElement === box) fit(out);
      });
    });
    observer.observe(box);
    observer.observe(out);
    if (box.parentElement) observer.observe(box.parentElement);
  }
  // Index from the decimal point so carry, grouping and fractional digits stay aligned.
  function slotsFor(text) {
    let place = text.split(".")[0].replace(/[^0-9]/g,"").length;
    return Array.from(text, char => ({
      char, key:char === "," ? ","+place : /[0-9]/.test(char) ? --place : char
    }));
  }
  function numberFlow(element, value) {
    const text = String(value).replace(/^−/,"-");
    let out = element.firstElementChild;
    if (element.childNodes.length !== 1 || !out?.classList.contains("ll-number-flow")) {
      out = document.createElement("span");
      out.className = "ll-number-flow";
      element.replaceChildren(out);
      watchSize(element,out);
    }
    const previous = out.textContent;
    if (previous === text) return;
    if (!styled) {
      const style = document.createElement("style");
      style.textContent = `
        .ll-number-box { min-width:0; max-width:100%; box-sizing:border-box; overflow:hidden; white-space:nowrap }
        .ll-number-box.ll-scroll-number { overflow-x:auto; text-align:left; justify-content:flex-start; touch-action:pan-x pan-y }
        .ll-number-flow { display:inline-block; width:max-content; flex:none; position:relative; white-space:nowrap; direction:ltr; font-variant-numeric:tabular-nums; vertical-align:bottom; clip-path:inset(0 -100%) }
        .ll-number-flow > span,.ll-number-flow > i { display:inline-block; transform-origin:right center }
        .ll-number-flow > i { position:absolute; top:0; pointer-events:none; user-select:none; font-style:normal }
        .ll-number-flow > i::before { content:attr(data-glyph) }`;
      document.head.append(style);
      styled = true;
    }
    const last = updates.get(out), time = performance.now();
    const rapid = !!last && time - last.time < 120;
    const numeric = /^-?[\d,]+\.?\d*$/.test(text);
    const motion = numeric && out.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!numeric) {
      updates.delete(out);
      out.textContent = text;
      fit(out);
      return;
    }
    const direction = Number(text.replaceAll(",","")) < Number(previous.replaceAll(",","")) ? -1 : 1;
    const timing = {duration:rapid ? 90 : 220, easing:"cubic-bezier(.2,.7,.25,1)"};
    // Keep each place alive through carries, precision changes and grouping.
    const before = last?.slots || new Map();
    const slots = new Map();
    const animate = motion && before.size > 0;
    const resize = animate && previous.replace(/\d/g,"0") !== text.replace(/\d/g,"0");
    if (!last) out.replaceChildren();
    if (last?.ghosts) for (const ghost of last.ghosts) ghost.remove();
    const ghosts = new Set();
    updates.set(out,{time,rapid,slots,ghosts});
    const left = resize ? out.offsetLeft : 0;
    if (resize) for (const old of before.values()) old.x = old.el.offsetLeft;
    const tokens = slotsFor(text);
    if (resize || !motion) {
      const keys = new Set(tokens.map(t=>t.key));
      for (const [key,old] of before) if (!keys.has(key)) old.el.remove();
    }
    for (const {key,char} of tokens) {
      const old = before.get(key);
      const el = old?.el || document.createElement("span");
      if (!old) out.insertBefore(el,out.children[slots.size] || null);
      if (char !== old?.char) el.textContent = char;
      slots.set(key,{el,char});
    }
    if (!last || resize || !motion) fit(out);
    const shift = resize ? Math.max(left - out.offsetLeft,
      (slots.get("-")?.el.offsetWidth || 0) - (before.get("-")?.width || 0)) : 0;
    if (slots.has("-")) slots.get("-").width = slots.get("-").el.offsetWidth;
    if (resize) for (const now of slots.values()) now.x = now.el.offsetLeft;
    for (const [key,now] of slots) {
      const {el,char} = now, old = before.get(key);
      const changed = old?.char !== char;
      const dx = resize && old ? old.x + shift - now.x : 0;
      if (!animate || !rapid || !last.rapid || resize) {
        old?.animation?.cancel();
      } else if (old?.animation?.playState === "running") {
        now.animation = old.animation;
        continue;
      }
      if (!animate || key === "-" || (!changed && !dx)) continue;
      if (rapid) {
        if (changed) now.animation = el.animate([{transform:"translateY("+direction*9+"%)"},{transform:"none"}],timing);
        continue;
      }
      now.animation = el.animate([{
        transform:`translate(${dx}px,${changed ? direction*100 : 0}%) scaleX(${old ? 1 : .2})`,
        opacity:old ? 1 : 0
      }, {transform:"none", opacity:1}],timing);
    }
    if (!animate) return;
    // Only outgoing glyphs need a second cell. Keep them out of the actual text.
    for (const [key,old] of before) {
      const now = slots.get(key);
      if (key === "-" || now?.char === old.char || (rapid && now)) continue;
      const ghost = document.createElement("i");
      ghost.dataset.glyph = old.char;
      ghost.setAttribute("aria-hidden","true");
      const x = resize ? old.x + shift : now.el.offsetLeft;
      ghost.style.left = x+"px";
      ghosts.add(ghost);
      out.append(ghost);
      ghost.animate([{transform:"none",opacity:rapid ? .25 : 1}, {
        transform:`translate(${resize && now ? now.x-x : 0}px,${-direction*100}%) scaleX(${now ? 1 : .2})`,
        opacity:now ? 1 : 0
      }],timing).onfinish = () => {ghost.remove(); ghosts.delete(ghost);};
    }
  }
  return numberFlow;
}
const numberFlow = createNumberFlow();
function display() {
  const out = $("output"), calc = current.calc;
  $("#expression").textContent = calc.op ? calc.left+" "+calc.op : calc.equation;
  const text = calc.value==="错误" ? L("错误","Error") :
    calc.value.includes("e") ? calc.value :
    calc.value.replace(/^-?\d+/, n=>n.replace(/\B(?=(\d{3})+(?!\d))/g,","));
  numberFlow(out, text);

}
function press(k) {
  if (document.activeElement.matches("button:not([data-do=key])")) {
    $("output").tabIndex = -1;
    $("output").focus({ preventScroll: true });
  }
  const line=current.calc.press(k);
  if (line) {
    historyRows.unshift({line,value:current.calc.value});
    if (historyRows.length>50) historyRows.pop();
  }
  display();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    all(".keys button")
      .find((b) => b.dataset.id === k)
      ?.animate([{ transform: "scale(.96)" }, { transform: "none" }], 120);
}
