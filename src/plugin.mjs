function plugin() {
  const p = local(active);
  head(
    p.name,
    iconBtn(
      "favorite",
      "star",
      L("切换收藏","Toggle favorite"),
      p.id,
      state.stars.includes(p.id) ? "on" : "",
    ) + iconBtn("assign","folder",L("加入收藏夹","Add to folder"),p.id) + iconBtn("options","dots",L("标签操作","Tab options"),current.key) + iconBtn("detail", "more", L("插件信息","Plugin info"), p.id),
  );
  page.innerHTML =
    '<div class="wrap"><div class="box"><div class="row"><h2>' +
    esc(p.name)+globe(p) +
    "</h2>" +
    btn("example", L("填入示例","Example"), "", "soft") +
    "</div><p>" +
    esc(p.description) +
    '</p>'+networkNote(p,true)+'<div class="' +
    (hasPlot(p) && !current.noPlot ? "geo" : "") +
    '"><div class="fields">' +
    p.inputs
      .map(
        (f) =>
          '<div class="field"><label for="value-'+f.id+'">' +
          esc(f.label) +
          " " +
          "</label>"+picker(f) +
          L('<input type="number" step="any" inputmode="decimal" placeholder="请输入" data-field="','<input type="number" step="any" inputmode="decimal" placeholder="Enter value" data-field="') +
          f.id + '" id="value-'+f.id+'" '+(p.network?.mode==="required" && p.network.field===f.id?"readonly":"")+'></div>',
      )
      .join("") +
    "</div>" +
    plotMarkup(p) +
    '</div><div id="issue" role="status"></div><div class="results"></div>' +
    (p.table?'<div id="ledger"></div>':"")+
    (hasPlot(p)?'<button class="soft" id="hidePlot"></button> ':"")+
    btn("reset", L("清空","Clear"), "", "soft") +
    "</div></div>";
  if(p.network?.mode==="required") {
    const input=$('[data-edge="'+p.network.field+'"]');
    if(input) input.readOnly=true;
  }
  bindMetric(p);
  if(p.table){current.book??=newBook();sheetRender(p);}
  if(hasPlot(p)) {
    const button=$("#hidePlot");
    const sync=()=>{
      $(".fields").parentNode.classList.toggle("geo",!current.noPlot);
      $(".plot, #drawing").hidden=!!current.noPlot;
      button.textContent=current.noPlot?L("显示图形","Show visual"):L("隐藏图形","Hide visual");
    };
    sync();
    button.onclick=()=>{current.noPlot=!current.noPlot;sync();recompute();remember();};
  }
}
function recompute() {
  const p = local(active),
    fields = all("[data-field]"),
    values = Object.fromEntries(
      fields
        .filter((f) => f.value !== "")
        .map((f) => [f.dataset.field, baseValue(p.inputs.find(row=>row.id===f.dataset.field),f.value)]),
    );
  const ready=networkStatus();
  const { ctx, issues, derived } = ready && Object.values(values).every(Number.isFinite)
    ? solve(p, values) : {ctx:{},issues:[ready?L("超出范围","Out of range"):L("需要有效的联网数据","Fresh data required")],derived:new Set()};
  const invalid = all("[data-field], [data-edge]").some((el) => el.validity.badInput);
  if (invalid) {
    issues.unshift(L("请输入完整的数字","Enter a complete number"));
    derived.clear();
    for (const f of p.outputs) ctx[f.id] = null;
  }
  fields.forEach((el, i) => {
    const f = p.inputs[i];
    const guessed = derived.has(f.id);
    const hint = guessed ? measure(ctx[f.id], f).text : L("请输入","Enter value");
    el.placeholder = hint;
    if (!p.diagram) return;
    const edge = $('[data-edge="' + f.id + '"]');
    if (document.activeElement !== edge && edge.value !== el.value)
      edge.value = el.value;
    const value = guessed ? measure(ctx[f.id], f, true).text : "";
    edge.placeholder = guessed ? "" : L("输入","Value");
    edge.parentElement.classList.toggle("derived", guessed);
    edge.parentElement.classList.toggle("long", value.length > 6 || (value.length>4 && edge.parentElement.clientWidth<108));
    edge.parentElement.querySelector(".measure").textContent = value;
    edge.setAttribute("aria-label", L("图上输入","Diagram input ") + f.label + value + " "+selectedUnit(f).unit);
    el.parentElement.classList.toggle("linked", document.activeElement === edge);
    edge.parentElement.classList.toggle("linked", document.activeElement === el);
  });
  $("#issue").textContent = issues.map(localError).join(" · ");
  $(".results").innerHTML = [
    ...p.inputs.filter((f) => derived.has(f.id)),
    ...p.outputs,
  ]
    .map((f) => {
      const { text, raw, approx } = measure(ctx[f.id], f);
      const unit = " " + esc(unitText(selectedUnit(f).unit));
      return "<div><small>" + esc(f.label) + "</small>"+(f.units?picker(f):"")+"<strong>" +
        text + unit + "</strong>" + (approx
          ? L("<details><summary>完整数值</summary>","<details><summary>Full precision</summary>") + raw + unit + "</details>"
          : "") + "</div>";
    })
    .join("");
  current.live=values;
  if(!current.noPlot) updatePlot(p,ctx);
  updateSheet(p,values,ready&&!invalid);
  if (!p.diagram || current.noPlot) return;
  drawTriangle(ctx, issues.length > 0, derived);
}

// Keep the inputs mounted while the SVG changes so touch keyboards stay open.
function diagramInputs(p) {
  return '<div id="drawing"><div class="sketch"></div>' +
    p.inputs.map((f) =>
      '<div class="edge edge-' + f.id + '">' + f.id +
      '<input type="number" inputmode="decimal" step="any" data-edge="' +
      f.id + L('" aria-label="图上输入','" aria-label="Diagram input ') + esc(f.label) + '">' +
      '<span class="measure"></span>'+picker(f)+'</div>').join("") + "</div>";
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
