const allowed = [
  "percent",
  "triangle",
  "chart",
  "cube",
  "bolt",
  "calc",
  "circle",
  "coin",
];
const ident = /^[a-z][a-z0-9_]{0,30}$/;
const own = (o, k) => Object.hasOwn(o, k);
function must(x, msg = "插件格式错误") {
  if (!x) throw Error(msg);
}
function keys(o, list) {
  must(
    o &&
      typeof o === "object" &&
      !Array.isArray(o) &&
      Object.keys(o).every((k) => list.includes(k)),
    "存在未定义字段",
  );
}
function strings(a, n = 100) {
  must(
    Array.isArray(a) &&
      a.length <= 50 &&
      a.every((s) => typeof s === "string" && s.trim() && s.length <= n),
    "文本字段无效",
  );
}
export function compare(a, b) {
  let y = b.split(".");
  return (
    a
      .split(".")
      .map((v, i) => v - y[i])
      .find(Boolean) || 0
  );
}
// Prefix expressions have no access to JavaScript functions or properties.
function expr(x, ctx, refs, depth = 0) {
  must(depth < 14, "公式嵌套过深");
  if (typeof x === "number") {
    must(Number.isFinite(x));
    return x;
  }
  if (typeof x === "string") {
    must(own(ctx, x), "未知变量 " + x);
    refs.add(x);
    return ctx[x];
  }
  must(
    Array.isArray(x) && ["+", "-", "*", "/", "sqrt", "abs"].includes(x[0]),
    "不支持的运算",
  );
  const [op, l, r] = x,
    single = ["sqrt", "abs"].includes(op);
  must(x.length === (single ? 2 : 3));
  const a = expr(l, ctx, refs, depth + 1),
    b = single ? 0 : expr(r, ctx, refs, depth + 1);
  if (a == null || b == null) return null;
  return op === "+"
    ? a + b
    : op === "-"
      ? a - b
      : op === "*"
        ? a * b
        : op === "/"
          ? a / b
          : op === "sqrt"
            ? Math.sqrt(a)
            : Math.abs(a);
}
export const compatible = p => p?.api===1 || p?.api===2;

// API 2 keeps decimal literals as bounded fractions until a settlement or UI boundary.
const roundingModes = ["halfUp","halfEven","floor","ceil","trunc"];
function fraction(n,d=1n) {
  if (!d || n.toString().length>512 || d.toString().length>512) throw RangeError();
  if (d<0n) {n=-n;d=-d;}
  let a=n<0n?-n:n,b=d;
  while(b) [a,b]=[b,a%b];
  return {n:n/a,d:d/a};
}
function decimal(x) {
  const [mantissa,exp="0"]=String(x).toLowerCase().split("e");
  const shift=Number(exp)-(mantissa.split(".")[1]?.length||0);
  const n=BigInt(mantissa.replace(".",""));
  return shift<0?fraction(n,10n**BigInt(-shift)):fraction(n*10n**BigInt(shift));
}
function numeric(a) {
  if(a==null) return null;
  if(!Number.isFinite(Number(a.n)) || !Number.isFinite(Number(a.d))) throw RangeError();
  const x=Number(a.n)/Number(a.d);
  if (!Number.isFinite(x) || (!x && a.n!==0n)) throw RangeError();
  return x;
}
function quantize(a,{digits,mode}) {
  const scale=10n**BigInt(digits), neg=a.n<0n;
  const n=(neg?-a.n:a.n)*scale;
  let q=n/a.d;
  const rem=n%a.d;
  if (mode==="halfUp" ? rem*2n>=a.d :
      mode==="halfEven" ? rem*2n>a.d || (rem*2n===a.d && q%2n!==0n) :
      rem!==0n && (neg?mode==="floor":mode==="ceil")) q++;
  if(q>9007199254740991n) throw RangeError();
  return fraction(neg?-q:q,scale);
}
function moneyExpr(x,ctx) {
  if(typeof x==="number") return decimal(x);
  if(typeof x==="string") return ctx[x];
  const [op,l,r]=x, a=moneyExpr(l,ctx);
  if(a==null) return null;
  if(op==="abs") return fraction(a.n<0n?-a.n:a.n,a.d);
  if(op==="sqrt") return decimal(Math.sqrt(numeric(a)));
  const b=moneyExpr(r,ctx);
  if(b==null) return null;
  if(op==="*") return fraction(a.n*b.n,a.d*b.d);
  if(op==="/") return fraction(a.n*b.d,a.d*b.n);
  if(op==="+" || op==="-") return fraction(a.n*b.d+(op==="+"?1n:-1n)*b.n*a.d,a.d*b.d);
  throw RangeError();
}
export function decimalSum(values) {
  let a=fraction(0n);
  for(const value of values) {
    const b=decimal(value);
    a=fraction(a.n*b.d+b.n*a.d,a.d*b.d);
  }
  return numeric(a);
}
export function splitAmount(amount,count,digits=2) {
  must(Number.isInteger(count)&&count>=1&&count<=200 && Number.isInteger(digits)&&digits>=0&&digits<=8);
  const value=quantize(decimal(amount),{digits,mode:"halfUp"});
  const parts=value.n*10n**BigInt(digits)/value.d, size=BigInt(count);
  const q=parts/size, r=parts%size;
  return Array.from({length:count},(_,i)=>Number(q+(BigInt(i)<(r<0n?-r:r)?(r<0n?-1n:1n):0n))/10**digits);
}

function checkInteraction(p) {
  const input=id=>p.inputs.find(f=>f.id===id);
  const output=id=>p.outputs.find(f=>f.id===id);
  const field=id=>input(id)||output(id);
  const editable=id=>input(id) && id!==p.network?.field;
  const bounded=x=>Number.isFinite(x)&&Math.abs(x)<=10000;
  const v=p.visual;
  must(p.spec===2 && !p.diagram && v && typeof v==="object","API 2 requires visual");
  for(const f of p.outputs) if (own(f,"settle")) {
    const s=f.settle;
    keys(s,["digits","mode"]);
    must(Number.isInteger(s.digits)&&s.digits>=0&&s.digits<=8&&roundingModes.includes(s.mode),"Invalid settlement");
  }
  if(v.kind==="none") {
    keys(v,["kind","reason"]);strings([v.reason],300);
  } else if(v.kind==="drawing") {
    keys(v,["kind","width","height","layers"]);
    must([v.width,v.height].every(x=>bounded(x)&&x>=32));
    must(Array.isArray(v.layers)&&v.layers.length>0&&v.layers.length<=96);
    for(const layer of v.layers) {
      keys(layer,["shape","args","fill","stroke","weight","path","text","field","edit","palette","bind"]);
      const shapes={rect:[4,5],line:[4],circle:[3],path:[0],text:[2]};
      must(own(shapes,layer.shape)&&typeof layer.shape==="string"&&Array.isArray(layer.args)&&
        shapes[layer.shape].includes(layer.args.length)&&layer.args.every(bounded),"Invalid vector");
      const color=x=>typeof x==="string"&&/^(#[a-fA-F0-9]{6}|none|currentColor)$/.test(x);
      for(const k of ["fill","stroke"]) if(own(layer,k)) must(color(layer[k]),"Invalid color");
      if(own(layer,"weight")) must(bounded(layer.weight)&&layer.weight>=0&&layer.weight<=64);
      if(layer.shape==="path") must(typeof layer.path==="string"&&/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,1000}$/.test(layer.path),"Invalid path");
      else must(!own(layer,"path"));
      if(own(layer,"text")) {must(layer.shape==="text");strings([layer.text],80);}
      if(own(layer,"field")) must(layer.shape==="text"&&field(layer.field));
      if(layer.shape==="text") must(layer.text||layer.field);
      if(own(layer,"edit")) must(editable(layer.edit));
      if(own(layer,"palette")) {
        const f=input(layer.edit);
        must(f&&Array.isArray(layer.palette)&&layer.palette.length>=2&&layer.palette.length<=32&&
          layer.palette.every(color)&&f.min===0&&f.max===layer.palette.length-1&&f.unit!=="%","Invalid palette");
      }
      if(own(layer,"bind")) {
        const b=layer.bind;
        keys(b,["index","field","scale","offset"]);
        must(Number.isInteger(b.index)&&b.index>=0&&b.index<layer.args.length&&field(b.field)&&bounded(b.scale)&&bounded(b.offset));
      }
    }
  } else {
    keys(v,["kind","value","write","inverse","max","threshold"]);
    must(["gauge","ring"].includes(v.kind)&&output(v.value)&&editable(v.write)&&
      Number.isFinite(v.max)&&v.max>0&&v.max<=1e6&&(!own(v,"threshold")||(field(v.threshold)&&field(v.threshold).unit===output(v.value).unit)),"Invalid visual binding");
    const ctx=Object.create(null), refs=new Set();
    for(const f of p.inputs) if(f.id!==v.write) ctx[f.id]=null;
    ctx[v.value]=null;
    expr(v.inverse,ctx,refs);
    must(refs.has(v.value),"Inverse must reference target");
  }
  if(own(p,"table")) {
    const t=p.table;
    keys(t,["columns","results","sum"]);
    for(const names of [t.columns,t.results,t.sum]) {
      strings(names,31);
      must(names.length<=12 && new Set(names).size===names.length);
    }
    must(t.columns.length&&t.columns.every(id=>editable(id)&&input(id).unit!=="%")&&
      t.results.length&&t.results.every(output)&&t.sum.every(id=>t.results.includes(id)),"Invalid table binding");
  }
}
export function reverseValue(p,values,target) {
  const v=p.visual;
  if(!Number.isFinite(target)||target<0||target>v.max) return null;
  try {
    const ctx=Object.create(null);
    for(const f of p.inputs) {
      const x=values[f.id];
      if(x==null) continue;
      const a=decimal(x);
      ctx[f.id]=f.unit==="%"?fraction(a.n,a.d*100n):a;
    }
    ctx[v.value]=decimal(target);
    const x=moneyExpr(v.inverse,ctx);
    if(x==null) return null;
    const f=p.inputs.find(f=>f.id===v.write);
    const y=numeric(f.unit==="%"?fraction(x.n*100n,x.d):x);
    const check=solve(p,{...values,[f.id]:y}).ctx[v.value];
    return check!=null&&Math.abs(check-target)<=1e-9*Math.max(1,Math.abs(target))?y:null;
  } catch {return null;}
}

export function solve(p, values, sums={}) {
  const ctx = Object.create(null),
    issues = [],
    given = new Set(),
    derived = new Set();
  for (const f of p.inputs) {
    let x = values[f.id];
    ctx[f.id] = null;
    if (x == null || x === "") continue;
    must(
      typeof x === "number" && Number.isFinite(x),
      f.label + " 请输入有效数字",
    );
    if (x < (f.min ?? -Infinity) || x > (f.max ?? Infinity))
      issues.push(f.label + " 超出范围");
    else {
      ctx[f.id] = f.unit === "%" ? x / 100 : x;
      given.add(f.id);
    }
  }
  for (const layer of p.visual?.layers||[]) {
    if(layer.palette && ctx[layer.edit]!=null && !Number.isInteger(ctx[layer.edit])) issues.push("Invalid palette index");
  }
  if (issues.length) return { ctx, issues, derived };
  for (const f of p.inputs)
    if (own(f, "expr")) {
      const y = expr(f.expr, ctx, new Set());
      if (y == null) continue;
      if (
        !Number.isFinite(y) ||
        y < (f.min ?? -Infinity) ||
        y > (f.max ?? Infinity)
      ) {
        issues.push("已知条件不能构成有效结果");
        break;
      }
      if (given.has(f.id)) {
        if (
          Math.abs(y - ctx[f.id]) >
          1e-8 * Math.max(Math.abs(y), Math.abs(ctx[f.id]))
        ) {
          issues.push("已知条件矛盾，请检查输入");
          break;
        }
      } else {
        ctx[f.id] = y;
        derived.add(f.id);
        break;
      }
    }
  if (issues.length) return { ctx, issues, derived };
  const exact=Object.create(null);
  if(p.api===2) for(const f of p.inputs) {
    if(ctx[f.id]==null) continue;
    const x=decimal(values[f.id]??ctx[f.id]);
    exact[f.id]=f.unit==="%"?fraction(x.n,x.d*100n):x;
  }
  for (const f of p.outputs) {
    let y;
    if(p.api===2) {
      try {
        let value=own(sums,f.id) ? (sums[f.id]==null?null:decimal(sums[f.id])) : moneyExpr(f.expr,exact);
        if(value!=null && f.settle) value=quantize(value,f.settle);
        y=numeric(value);
        exact[f.id]=value;
      } catch {y=NaN;}
    } else y = expr(f.expr, ctx, new Set());
    if (y != null && !Number.isFinite(y)) {
      issues.push(f.label + " 无法计算，请检查分母或取值范围");
      y = null;
    }
    ctx[f.id] = y;
  }
  return { ctx, issues, derived };
}
function extensions(p, listing) {
  if (!own(p,"spec")) {
    must(!own(p,"network") && !own(p,"en"),"缺少规范版本");
    return;
  }
  must(p.spec === 2);
  const n = p.network, en = p.en;
  keys(en, ["name","description","tags","labels","changes"]);
  strings([en.name,en.description,en.changes],300);
  strings(en.tags);
  must(Array.isArray(en.labels) && en.labels.length ===
    (listing ? p.labels.length : p.inputs.length + p.outputs.length));
  en.labels.forEach(x=>strings([x],48));
  if (n?.mode === "offline") return keys(n,["mode"]);
  keys(n,["mode","url","field","path","purpose","purposeEn","ttl"]);
  must(["optional","required"].includes(n.mode),"联网声明无效");
  strings([n.purpose,n.purposeEn],300);
  strings([n.url],500);
  const url = new URL(n.url);
  must(n.url.startsWith("https://") && url.protocol==="https:" && !url.username && !url.password &&
    !url.hash && !/[{}\\\s]/.test(n.url) && url.hostname.includes(".") &&
    !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.|0\.)/.test(url.hostname) && Number.isInteger(n.ttl) && n.ttl>=1 && n.ttl<=86400,"联网地址或有效期无效");
  strings(n.path);
  must(n.path.length && n.path.length<=8 && typeof n.field==="string" && ident.test(n.field));
  if (!listing) must(p.inputs.some(f=>f.id===n.field),"联网字段无效");
}
function validateUnits(f, spec) {
  if (!spec) return must(!own(f,"fixed") && !own(f,"units"));
  must(own(f,"fixed") !== own(f,"units"),"必须声明换算单位或固定原因");
  if (own(f,"fixed")) return strings([f.fixed],300);
  must(Array.isArray(f.units) && f.units.length && f.units.length <= 32);
  const names = new Set([f.unit]);
  for (const u of f.units) {
    keys(u,["unit","scale","offset"]);
    strings([u.unit],10);
    must(!names.has(u.unit) && Number.isFinite(u.scale) && u.scale>0 &&
      (!own(u,"offset") || Number.isFinite(u.offset)),"单位重复或换算无效");
    names.add(u.unit);
  }
}
export function unitChoice(f, symbol) {
  return f.units?.find(u=>u.unit===symbol) || {unit:f.unit,scale:1};
}
export function convertUnit(x, from, to) {
  if (x == null || from.unit===to.unit) return x;
  return (x*from.scale+(from.offset||0)-(to.offset||0))/to.scale;
}

const metadata = [
  "spec","en","network",
  "id", "version", "name", "author", "api", "paths", "tags",
  "description", "icon", "changes", "license",
];
function validateMetadata(p, listing = false) {
  extensions(p,listing);
  must(
    (listing ? Number.isSafeInteger(p.api) && p.api > 0 : compatible(p)) &&
      typeof p.id === "string" && typeof p.version === "string" &&
      !own(Object.prototype, p.id) &&
      /^[a-z][a-z0-9.-]{1,60}$/.test(p.id) &&
      /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(p.version),
    "不兼容的插件 ID 或版本",
  );
  strings(
    [p.id, p.version, p.name, p.author, p.license, p.description, p.changes],
    300,
  );
  strings(p.paths);
  strings(p.tags);
  must(
    p.paths.length &&
      p.paths.every(
        (s) => s.split("/").length <= 6 && !s.split("/").includes(""),
      ),
  );
  must(
    allowed.includes(p.icon) &&
      (!own(p, "diagram") || p.diagram === "triangle"),
  );
}

// The index contains searchable labels only, never expressions or tests.
export function indexEntry(p, size, sha256) {
  return {
    ...Object.fromEntries(metadata.filter(key=>own(p,key)).map(key => [key, p[key]])),
    labels: [...p.inputs, ...p.outputs].map(f => f.label),
    size, sha256,
  };
}
export function validateIndex(index) {
  keys(index, ["format", "items"]);
  must(index.format === 2 && Array.isArray(index.items) && index.items.length <= 500);
  const ids = new Set();
  for (const p of index.items) {
    keys(p, [...metadata, "labels", "size", "sha256"]);
    validateMetadata(p, true);
    must(!ids.has(p.id), "目录 ID 重复");
    ids.add(p.id);
    must(Array.isArray(p.labels) && p.labels.length >= 1 && p.labels.length <= 64 &&
      p.labels.every(s => typeof s === "string" && s.trim() && s.length <= 48));
    must(Number.isInteger(p.size) && p.size > 0 && p.size <= 65536);
    must(typeof p.sha256 === "string" && /^[a-f0-9]{64}$/.test(p.sha256));
  }
  return index.items;
}
export function validate(p) {
  keys(p, [...metadata, "inputs", "outputs", "tests", "diagram",...(p.api===2?["visual","table"]:[])]);
  validateMetadata(p);
  must(
    Array.isArray(p.inputs) &&
      p.inputs.length &&
      p.inputs.length <= 24 &&
      Array.isArray(p.outputs) &&
      p.outputs.length <= 40,
  );
  const ctx = Object.create(null);
  for (const f of [...p.inputs, ...p.outputs]) {
    keys(f, ["id", "label", "unit", "min", "max", "expr", "digits","units","fixed",...(p.api===2&&p.outputs.includes(f)?["settle"]:[])]);
    validateUnits(f,p.spec);
    strings([f.id, f.label], 48);
    must(
      ident.test(f.id) &&
        !own(ctx, f.id) &&
        typeof f.unit === "string" &&
        f.unit.length <= 10,
    );
    for (const k of ["min", "max"]) if (own(f, k)) must(Number.isFinite(f[k]));
    must((f.min ?? -Infinity) <= (f.max ?? Infinity));
    if (own(f, "digits"))
      must(Number.isInteger(f.digits) && f.digits >= 0 && f.digits <= 10);
    ctx[f.id] = null;
  }
  for (const f of p.outputs) delete ctx[f.id];
  for (const f of p.inputs)
    if (own(f, "expr")) {
      const refs = new Set();
      expr(f.expr, ctx, refs);
      must(
        !refs.has(f.id) && f.unit !== "%" && refs.size === p.inputs.length - 1,
        "反求须使用其余全部输入",
      );
    }
  if(p.api===2) checkInteraction(p);
  if (p.diagram)
    must(
      p.inputs.map((f) => f.id).join() === "a,b,c" &&
        p.inputs.every((f) => f.unit === "cm"),
    );
  for (const f of p.outputs) {
    expr(f.expr, ctx, new Set());
    ctx[f.id] = null;
  }
  must(
    Array.isArray(p.tests) && p.tests.length && p.tests.length <= 30,
    "缺少算例",
  );
  for (const t of p.tests) {
    keys(t, ["in", "out", "error"]);
    keys(
      t.in,
      p.inputs.map((f) => f.id),
    );
    const { ctx: c, issues } = solve(p, t.in);
    if (own(t, "error")) must(typeof t.error === "boolean");
    if (t.error === true) {
      must(issues.length, "错误算例未触发");
      continue;
    }
    keys(t.out, Object.keys(ctx));
    must(!issues.length && Object.keys(t.out).length, "算例错误");
    for (const [k, v] of Object.entries(t.out))
      must(
        Number.isFinite(v) &&
          Number.isFinite(c[k]) &&
          Math.abs(c[k] - v) <= 1e-8 * Math.max(1, Math.abs(v)),
        p.name + " 算例失败 " + k,
      );
  }
  return p;
}

export function sheetTotals(p,rows,shared,run=solve) {
  const t=p.table;
  const results=rows.map(r=>run(p,{...shared,...r}).ctx);
  const included=rows.map((row,i)=>t.columns.some(k=>row[k]!=null)?i:-1).filter(i=>i>=0);
  const aggregate=(items,key)=>{
    const xs=included.map(i=>items[i][key]);
    if(!xs.length||xs.some(x=>!Number.isFinite(x))) return null;
    try {return decimalSum(xs);} catch {return null;}
  };
  const values=Object.fromEntries(t.columns.map(k=>[k,aggregate(results,k)]));
  const sums=Object.fromEntries(t.sum.map(k=>[k,aggregate(results,k)]));
  const total=run(p,{...shared,...values},sums).ctx;
  return {results,total};
}
