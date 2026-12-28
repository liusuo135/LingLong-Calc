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
    ) + iconBtn("assign","folder","加入收藏夹",p.id) + iconBtn("options","dots","标签操作",current.key) + iconBtn("detail", "more", "插件信息", p.id),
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
    (p.diagram ? diagramInputs(p) : "") +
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
  const invalid = all("[data-field], [data-edge]").some((el) => el.validity.badInput);
  if (invalid) {
    issues.unshift("请输入完整的数字");
    derived.clear();
    for (const f of p.outputs) ctx[f.id] = null;
  }
  fields.forEach((el, i) => {
    const f = p.inputs[i];
    const guessed = derived.has(f.id);
    const hint = guessed ? formatMeasure(ctx[f.id], f).text : "请输入";
    el.placeholder = hint;
    if (!p.diagram) return;
    const edge = $('[data-edge="' + f.id + '"]');
    if (document.activeElement !== edge && edge.value !== el.value)
      edge.value = el.value;
    const value = guessed ? formatMeasure(ctx[f.id], f, true).text : "";
    edge.placeholder = guessed ? "" : "输入";
    edge.parentElement.classList.toggle("derived", guessed);
    edge.parentElement.classList.toggle("long", value.length > 7);
    edge.parentElement.querySelector(".measure").textContent = value;
    edge.setAttribute("aria-label", "图上输入" + f.label + value + " 厘米");
    el.parentElement.classList.toggle("linked", document.activeElement === edge);
    edge.parentElement.classList.toggle("linked", document.activeElement === el);
  });
  $("#issue").textContent = issues.join(" · ");
  $(".results").innerHTML = [
    ...p.inputs.filter((f) => derived.has(f.id)),
    ...p.outputs,
  ]
    .map((f) => {
      const { text, raw, approx } = formatMeasure(ctx[f.id], f);
      const unit = " " + esc(f.unit);
      return "<div><small>" + esc(f.label) + "</small><strong>" +
        text + unit + "</strong>" + (approx
          ? "<details><summary>完整数值</summary>" + raw + unit + "</details>"
          : "") + "</div>";
    })
    .join("");
  if (!p.diagram) return;
  drawTriangle(ctx, issues.length > 0, derived);
}

// Keep the inputs mounted while the SVG changes so touch keyboards stay open.
function diagramInputs(p) {
  return '<div id="drawing"><div class="sketch"></div>' +
    p.inputs.map((f) =>
      '<label class="edge edge-' + f.id + '">' + f.id +
      '<input type="number" inputmode="decimal" step="any" data-edge="' +
      f.id + '" aria-label="图上输入' + esc(f.label) + '，厘米">' +
      '<span class="measure"></span><small>cm</small></label>').join("") + "</div>";
}
function drawTriangle(ctx, conflict, derived) {
  const ratio = ctx.a > 0 && ctx.b > 0 && !conflict ? ctx.a / ctx.b : 0.75;
  const w = Math.min(190, 146 / ratio), h = Math.min(146, 190 * ratio);
  const x = 116 + w, y = 184 - h;
  const focus = document.activeElement.dataset;
  $("#drawing").classList.toggle("conflict", conflict);
  $(".sketch").innerHTML =
    '<svg viewBox="0 0 330 250" aria-hidden="true">' +
    '<path fill="var(--mint)" stroke="none" d="M116 184V' +
    y + "L" + x + ' 184Z"/>' +
    (Math.min(w, h) > 15 ? '<path d="M116 172h12v12"/>' : "") +
    [
      ["a", 116, 184, 116, y, 98, 113],
      ["b", 116, 184, x, 184, 210, 207],
      ["c", 116, y, x, 184, 244, 51],
    ].map(([id, x1, y1, x2, y2, tx, ty]) => {
      const d = "M" + x1 + " " + y1 + "L" + x2 + " " + y2;
      const hot = (focus.field || focus.edge) === id;
      return '<g data-do="focus" data-id="' + id + '" class="' +
        (hot ? "hot " : "") + (derived.has(id) ? "derived" : "") +
        '"><path class="leader" d="M' + tx + " " + ty + "L" +
        (x1+x2)/2 + " " + (y1+y2)/2 + '"/><path d="' + d +
        '"/><path stroke="transparent" style="stroke-width:20" d="' + d + '"/></g>';
    }).join("") + "</svg>";
}
