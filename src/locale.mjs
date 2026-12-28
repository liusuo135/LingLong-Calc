const english = () => state.language === "en" ||
  (state.language === "system" && !/^zh/i.test(navigator.language));
function L(zh,en) { return english() ? en : zh; }
function local(p) {
  if (!english() || !p?.en) return p;
  const copy={...p,...p.en};
  if (p.inputs) {
    const rows=[...p.inputs,...p.outputs].map((f,i)=>({...f,label:p.en.labels[i]}));
    copy.inputs=rows.slice(0,p.inputs.length);
    copy.outputs=rows.slice(p.inputs.length);
  }
  return copy;
}
function applyLanguage() {
  document.documentElement.lang=L("zh-CN","en");
  $("#toast").textContent="";
  document.title=L("玲珑计算器 · LingLong Calc","LingLong Calc");
  $("#shade").setAttribute("aria-label",L("收起导航","Close navigation"));
  desk[0].name=L("基础计算器","Calculator");
}
function groupInfo(path) {
  const [a,b]=path.split("/");
  const parent=own(taxonomy,a)?taxonomy[a]:taxonomy["其他"];
  return [parent,own(parent.children,b)?parent.children[b]:null];
}
function translatedPath(path, asEnglish=english()) {
  if (!asEnglish) return path;
  let table=taxonomy;
  return path.split("/").map(name=>{
    const n=table&&own(table,name)?table[name]:null;
    table=n?.children;
    return n?.en||name;
  }).join("/");
}
function catLabel(key) {return translatedPath(key).split("/").pop();}
function catArt(path) {
  const [parent,child]=groupInfo(path);
  const leaf=child?.children?.[path.split("/")[2]];
  return '<svg class="catArt" aria-hidden="true" style="color:'+parent.color+
    '" viewBox="0 0 24 24"><path d="'+categoryIcons[leaf?.icon||child?.icon||parent.icon]+'"/></svg>';
}
function localError(msg) {
  if (!english()) return msg;
  const pairs=[
    ["已知条件矛盾，请检查输入","Conflicting values. Check your inputs."],
    ["已知条件不能构成有效结果","No valid solution for these values."],
    ["无法计算，请检查分母或取值范围","cannot be calculated. Check denominator and range."],
    ["超出范围","out of range"],["未知变量","Unknown variable"],["存在未定义字段","Unknown property"],
    ["不支持的运算","Unsupported operation"],["插件格式错误","Invalid package"],
    ["不兼容的插件 ID 或版本","Incompatible ID or version"],["公式嵌套过深","Expression too deep"],
    [" · 长度 "," · Length "],["，上限 ",", maximum "],["需要非空文本","Non-empty text required"],
    ["预期为对象","Expected object"],["文本列表无效","Invalid text list"],
    ["文本字段无效","Invalid text"],["请输入有效数字","Enter a valid number"],
    ["反求须使用其余全部输入","Inverse must use all other inputs"],
    ["必须声明换算单位或固定原因","Declare units or a fixed-unit reason"],
    ["单位重复或换算无效","Duplicate or invalid unit"],["缺少规范版本","Missing spec"],
    ["缺少算例","Missing tests"],["错误算例未触发","Expected error not triggered"],["算例失败","test failed"],
    ["算例错误","Invalid test"],["联网声明无效","Invalid network declaration"],
    ["联网地址或有效期无效","Invalid URL or TTL"],["联网字段无效","Invalid network target"]
  ];
  return pairs.reduce((s,[a,b])=>s.replace(a,b),msg);
}
