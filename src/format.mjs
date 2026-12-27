// Display only. Never feed the rounded representation back into solve().
export function formatMeasure(x, f, compact = false) {
  if (x == null) return { text: "—", raw: "" };
  const value = f.unit === "%" ? x * 100 : x;
  if (!Number.isFinite(value)) return { text: "超出范围", raw: "" };
  const digits = compact ? 2 : (f.digits ?? 6);
  const abs = Math.abs(value);
  const scientific = abs >= (compact ? 10000 : 1e12) ||
    (abs > 0 && abs < 10 ** -Math.max(1, digits));
  const options = { useGrouping: false, maximumFractionDigits: digits };
  const rounded = value.toLocaleString("en-US", {
    ...options, notation: scientific ? "scientific" : "standard",
  });
  const approx = Number(rounded) !== value;
  const text = rounded.replace(/E(-?\d+)$/, (_, exp) =>
    "×10" + [...exp].map(c => c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join(""));
  return {
    text: (approx ? "≈ " : compact ? "= " : "") + text,
    raw: String(value),
    approx,
  };
}
