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
export function solve(p, values) {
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
  for (const f of p.outputs) {
    let y = expr(f.expr, ctx, new Set());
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
    (listing ? Number.isSafeInteger(p.api) && p.api > 0 : p.api === 1) &&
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
  keys(p, [...metadata, "inputs", "outputs", "tests", "diagram"]);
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
    keys(f, ["id", "label", "unit", "min", "max", "expr", "digits","units","fixed"]);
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
