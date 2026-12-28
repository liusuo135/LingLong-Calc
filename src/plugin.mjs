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
  mountLayout(p);
  bindMetric(p);
  if(p.table){current.book??=newBook();sheetRender(p);}
  if(hasPlot(p)) {
    const button=$("#hidePlot");
    const sync=()=>{
      if(!p.layout)$(".fields").parentNode.classList.toggle("geo",!current.noPlot);
      ($("#plotGroup")||$(".plot, #drawing")).hidden=!!current.noPlot;
      button.textContent=current.noPlot?L("显示图形","Show visual"):L("隐藏图形","Hide visual");
    };
    sync();
    button.onclick=()=>{current.noPlot=!current.noPlot;sync();recompute();remember();};
  }
}
function recompute() {
  const p = local(active);
  syncControls(p);
  const fields = all("[data-field]"),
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
    const f = fieldBy(p,el.dataset.field);
    const guessed = derived.has(f.id);
    const hint = guessed ? measure(ctx[f.id], f).text : L("请输入","Enter value");
    el.placeholder = hint;
    const exact=current.exact[f.id];
    const raw=exact==null?null:displayNumber(f,exact);
    const approx=el.value!==""&&raw!=null&&Number(el.value)!==raw;
    let detail=el.parentElement.querySelector(".exactInput");
    if(approx&&!detail){
      detail=document.createElement("details");
      detail.className="exactInput";
      detail.innerHTML="<summary>≈ "+L("已舍入，查看原值","Rounded · Show original")+"</summary><span></span>";
      el.after(detail);
    }
    if(approx)detail.lastChild.textContent=String(raw);
    else detail?.remove();

    const edge = $('[data-edge="' + f.id + '"]');
    if(!edge)return;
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
      const unit = " " + esc(f.unitFrom?linkedUnit(f.unitFrom):unitText(selectedUnit(f).unit));
      return "<div><small>" + esc(f.label) + "</small>"+(f.units?picker(f):"")+"<strong>" +
        text + unit + "</strong>" + (approx
          ? L("<details><summary>完整数值</summary>","<details><summary>Full precision</summary>") + raw + unit + "</details>"
          : "") + "</div>";
    })
    .join("");
  current.inferred=derived;
  current.live=values;
  if(!current.noPlot) updatePlot(p,ctx);
  updateSheet(p,values,ready&&!invalid);
}

function diagramInputs(p) {
  const v=p.visual;
  return '<div id="drawing" style="aspect-ratio:'+v.width+'/'+v.height+'"><div class="sketch"></div>' +
    v.pins.map(pin=>{
      const f=fieldBy(p,pin.field);
      return '<div class="edge edge-'+f.id+'" style="left:min(68%,'+pin.x+'%);top:min(calc(100% - 46px),'+pin.y+'%)">'+esc(f.id)+
        '<input type="number" inputmode="decimal" step="any" data-edge="'+f.id+'" aria-label="'+esc(f.label)+'">'+
        '<span class="measure"></span>'+picker(f)+'</div>';
    }).join("")+"</div>";
}
