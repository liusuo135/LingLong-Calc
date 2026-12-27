function plugin() {
  const p = active;
  head(
    p.name,
    iconBtn(
      "favorite",
      "star",
      "切换收藏",
      p.id,
      state.stars.includes(p.id) ? "on" : "",
    ) + iconBtn("detail", "more", "插件信息", p.id),
  );
  page.innerHTML =
    '<div class="wrap"><div class="box"><div class="row"><h2>' +
    esc(p.name) +
    "</h2>" +
    btn("example", "填入示例", "", "soft") +
    "</div><p>" +
    esc(p.description) +
    '</p><div class="' +
    (p.diagram ? "geo" : "") +
    '"><div class="fields">' +
    p.inputs
      .map(
        (f) =>
          "<label>" +
          esc(f.label) +
          " " +
          esc(f.unit) +
          '<input type="number" step="any" inputmode="decimal" placeholder="请输入" data-field="' +
          f.id +
          '"></label>',
      )
      .join("") +
    "</div>" +
    (p.diagram ? '<div id="drawing"></div>' : "") +
    '</div><div id="issue" role="status"></div><div class="results"></div>' +
    btn("reset", "清空", "", "soft") +
    "</div></div>";
  recompute();
}
function recompute() {
  const p = active,
    fields = all("[data-field]"),
    values = Object.fromEntries(
      fields
        .filter((f) => f.value !== "")
        .map((f) => [f.dataset.field, Number(f.value)]),
    );
  const { ctx, issues, derived } = solve(p, values);
  const fmt = (x, f) =>
    x == null
      ? "—"
      : (x * (f.unit === "%" ? 100 : 1)).toLocaleString("zh-CN", {
          maximumFractionDigits: f.digits ?? 6,
        });
  fields.forEach((el, i) => {
    const f = p.inputs[i];
    el.placeholder = derived.has(f.id) ? "推算 " + fmt(ctx[f.id], f) : "请输入";
  });
  $("#issue").textContent = issues.join(" · ");
  $(".results").innerHTML = [
    ...p.inputs.filter((f) => derived.has(f.id)),
    ...p.outputs,
  ]
    .map(
      (f) =>
        "<div><small>" +
        esc(f.label) +
        "</small><strong>" +
        fmt(ctx[f.id], f) +
        " " +
        esc(f.unit) +
        "</strong></div>",
    )
    .join("");
  if (!p.diagram) return;
  const ratio = ctx.a && ctx.b && !issues.length ? ctx.a / ctx.b : 0.75;
  const w = Math.min(215, 150 / ratio),
    h = w * ratio,
    x = 64 + w,
    y = 205 - h;
  $("#drawing").innerHTML =
    '<svg viewBox="0 0 320 250"><path fill="var(--mint)" stroke="none" d="M64 205V' +
    y +
    "L" +
    x +
    ' 205Z"/><path d="M64 192h13v13"/>' +
    [
      ["a", 64, 205, 64, y, 36, 205 - h / 2],
      ["b", 64, 205, x, 205, 64 + w / 2, 228],
      ["c", 64, y, x, 205, 90 + w / 2, 191 - h / 2],
    ]
      .map(([id, x1, y1, x2, y2, tx, ty], i) => {
        const d = "M" + x1 + " " + y1 + "L" + x2 + " " + y2;
        return (
          '<g data-do="focus" data-id="' +
          id +
          '" class="' +
          (document.activeElement.dataset.field === id ? "hot" : "") +
          '"><path d="' +
          d +
          '"/><path stroke="transparent" style="stroke-width:20" d="' +
          d +
          '"/><text text-anchor="middle" x="' +
          tx +
          '" y="' +
          ty +
          '">' +
          id +
          (ctx[id] ? "=" + Number(ctx[id].toPrecision(4)) : "") +
          "</text></g>"
        );
      })
      .join("") +
    "</svg>";
}
