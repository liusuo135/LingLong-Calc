const english = () =>
  state.language === "en" || (state.language === "system" && !/^zh/i.test(navigator.language));
function L(zh, en) {
  return english() ? en : zh;
}
function refreshLanguage() {
  const panel = dialog.open && $(".prefs") && dialog.dataset.panel;
  const y = page.scrollTop;
  applyLanguage();
  sidebar();
  if (route==="market") market();
  else home();
  page.scrollTop=y;
  if (panel) settings(panel);
  else if (dialog.open && $("#aiGuide")) showGuide(dialog.dataset.category);
}
function applyLanguage() {
  document.documentElement.lang = L("zh-CN", "en");
  $("#toast").textContent = "";
  document.title = L("玲珑计算器 · LingLong Calc", "LingLong Calc");
  $("#shade").setAttribute("aria-label", L("收起导航", "Close navigation"));
  desk[0].name = L("基础计算器", "Calculator");
}
