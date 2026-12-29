const english = () =>
  state.language === "en" || (state.language === "system" && !/^zh/i.test(navigator.language));
function L(zh, en) {
  return english() ? en : zh;
}
function applyLanguage() {
  document.documentElement.lang = L("zh-CN", "en");
  $("#toast").textContent = "";
  document.title = L("玲珑计算器 · LingLong Calc", "LingLong Calc");
  $("#shade").setAttribute("aria-label", L("收起导航", "Close navigation"));
  desk[0].name = L("基础计算器", "Calculator");
}
