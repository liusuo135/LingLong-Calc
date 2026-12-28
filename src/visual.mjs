// The plugin supplies numeric geometry and bindings, never markup or handlers.
function inputBy(id) {return active.inputs.find(f=>f.id===id);}
function fieldBy(p,id) {return [...p.inputs,...p.outputs].find(f=>f.id===id);}
function caption(f,x) {
  return x==null?"—":measure(x,f).text+" "+(f.unitFrom?linkedUnit(f.unitFrom):unitText(selectedUnit(f).unit));
}
function setBound(id,value,compact=false) {
  putBase(inputBy(id),value,compact);
  recompute();
  remember();
}
function drawLayers(p,ctx,find) {
  const v=p.visual, ns="http://www.w3.org/2000/svg";
  const host=find("#artboard")||find(".sketch"), svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 "+v.width+" "+v.height);
  svg.setAttribute("aria-label",p.name);
  const attributes={line:["x1","y1","x2","y2"],rect:["x","y","width","height","rx"],
    circle:["cx","cy","r"],text:["x","y"],path:[]};
  const controls=document.createElement("div");
  for(const s of v.layers) {
    const el=document.createElementNS(ns,s.shape);
    const args=s.coords?s.coords.map((x,i)=>{
      const n=graphNumber(x,ctx);
      return n==null?s.args[i]:Math.max(-10000,Math.min(10000,n));
    }):[...s.args];
    if(s.bind) {
      const b=s.bind,x=ctx[b.field];
      if(x==null) continue;
      args[b.index]=Math.min(10000,Math.max(-10000,x*b.scale+b.offset));
    }
    if(s.shape==="polygon") el.setAttribute("points",args.join(" "));
    else args.forEach((x,i)=>{
      const key=attributes[s.shape][i];
      el.setAttribute(key,["width","height","r","rx"].includes(key)?Math.max(0,x):x);
    });
    if(s.shape==="path") el.setAttribute("d",s.path);
    el.setAttribute("fill",s.palette?.[ctx[s.edit]]??s.fill??"none");
    el.setAttribute("stroke",s.stroke??"none");
    el.setAttribute("stroke-width",s.weight??1);
    if(s.opacity!=null)el.setAttribute("opacity",s.opacity);
    if(s.dash)el.setAttribute("stroke-dasharray","3 4");
    if(s.shape==="text") {
      el.textContent=(L(s.text,s.en??s.text)||"")+(s.field?caption(fieldBy(p,s.field),ctx[s.field]):"");
      if(!s.fill) el.setAttribute("fill","currentColor");
    }
    if(s.edit) {
      const f=fieldBy(p,s.edit);
      el.setAttribute("role","button");
      el.setAttribute("tabindex","0");
      el.setAttribute("aria-label",f.label+" · "+caption(f,ctx[f.id]));
      el.style.cursor="pointer";
      const change=()=>{
        if(s.palette) setBound(f.id,((ctx[f.id]??-1)+1)%s.palette.length);
        else ($("[data-edge="+f.id+"]")||$("#value-"+f.id)).focus();
      };
      el.onclick=change;
      el.onkeydown=e=>{
        if(e.key==="Enter"||e.key===" ") {
          e.preventDefault();
          const i=[...svg.children].indexOf(el);
          change();
          if(s.palette) host.querySelector("svg").children[i]?.focus();
        }
      };
      if(s.palette) {
        const row=document.createElement("div");
        row.className="swatches";
        const label=document.createElement("span");
        label.textContent=f.label;
        row.append(label);
        s.palette.forEach((color,i)=>{
          const choice=document.createElement("button");
          choice.style.setProperty("--swatch",color);
          choice.textContent=i;
          choice.setAttribute("aria-label",f.label+" "+i);
          choice.setAttribute("aria-pressed",ctx[f.id]===i);
          choice.onclick=()=>{
            setBound(f.id,i);
            host.querySelectorAll(".swatches button")[[...controls.querySelectorAll("button")].indexOf(choice)]?.focus({preventScroll:true});
          };
          row.append(choice);
        });
        controls.append(row);
      }
    }
    if(s.edit && v.pins) {
      if(current.inferred?.has(s.edit)) el.setAttribute("stroke-dasharray","6 4");
      if([document.activeElement.dataset.edge,document.activeElement.dataset.field].includes(s.edit))
        el.setAttribute("stroke-width",Math.min(64,(s.weight||1)+2));
    }
    svg.append(el);
  }
  host.replaceChildren(svg,controls);
}
function hasPlot(p) {return (p.visual && p.visual.kind!=="none");}
function plotMarkup(p) {
  if(p.visual?.kind!=="group")return singlePlot(p);
  const plots=visualsOf(p).map((visual,i)=>{
    const body=singlePlot({...p,visual}).replace(/ id="([a-zA-Z]+)"/g,' data-part="$1"');
    return '<div data-plot="'+i+'">'+body+'</div>';
  });
  return '<div id="plotGroup" class="'+(p.visual.layout||"stack")+'">'+plots.join("")+'</div>';
}
// Each child owns its controls. All writes still go through the same form.
function eachPlot(p,render){
  if(!hasPlot(p))return;
  if(p.visual.kind!=="group")return render(p,$);
  visualsOf(p).forEach((visual,i)=>{
    const root=$('#plotGroup [data-plot="'+i+'"]');
    const find=selector=>root.querySelector(selector.replace(/#([a-zA-Z]+)/g,'[data-part="$1"]'));
    render({...p,visual},find);
  });
}
function singlePlot(p) {
  if(p.visual?.pins?.length) return diagramInputs(p);
  if(!hasPlot(p)) return "";
  const v=p.visual;
  if(v.kind==="drawing") return '<div class="plot" id="artboard"></div>';
  const label=esc(fieldBy(p,v.value).label);
  const ring=v.kind==="ring";
  const d=ring?"M120 19a86 86 0 1 1-.01 0":"M25 121a95 95 0 0 1 190 0";
  return '<div class="plot" id="metric" data-kind="'+v.kind+'"><div class="arc">'+
    '<svg class="scale" viewBox="0 0 240 '+(ring?210:146)+'" aria-hidden="true">'+
    '<path class="track" d="'+d+'"/><path class="progress" pathLength="100" d="'+d+'"/>'+
    '<circle class="limit" r="5"/><circle class="point" r="8"/></svg>'+
    '<div class="metricText"><small>'+label+'</small><strong id="reading"></strong></div></div>'+
    '<div id="threshold"></div><input id="adjust" type="range" min="0" max="1000" aria-label="'+label+'">'+
    '<label class="target">'+L("目标","Target")+" "+label+'<input id="goalValue" type="number" step="any" inputmode="decimal"><span id="targetUnit"></span></label>'+
    '<small id="targetHint" role="status"></small></div>';
}
function targetHint(p) {
  return L("调整目标值，反算","Adjust to solve for ")+fieldBy(p,p.visual.write).label;
}
function bindMetric(p) {eachPlot(p,bindOne);}
function bindOne(p,$) {
  const v=p.visual, slider=$("#adjust");
  if(!slider) return;
  const track=$("#metric .scale");
  function move(e) {
    const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(track.getScreenCTM().inverse());
    const ring=v.kind==="ring";
    let angle=ring?Math.atan2(pt.x-120,105-pt.y):Math.atan2(pt.x-120,121-pt.y)+Math.PI/2;
    if(ring&&angle<0) angle+=2*Math.PI;
    const ratio=Math.min(1,Math.max(0,angle/(ring?2*Math.PI:Math.PI)));
    writeTarget(p,Math.round(ratio*1000)/1000*v.max,$);
  }
  track.onpointerdown=e=>{track.setPointerCapture(e.pointerId);move(e);};
  track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId)) move(e);};
  slider.oninput=()=>writeTarget(p,Number(slider.value)/1000*v.max,$);
  const box=$("#goalValue");
  box.oninput=()=>{
    if(!box.value) return;
    const f=fieldBy(p,v.value);
    const base=convertUnit(box.valueAsNumber,selectedUnit(f),baseUnit(f));
    writeTarget(p,f.unit==="%"?base/100:base,$);
  };
  box.onblur=()=>{if($("#goalValue")===box) recompute();};
}
function writeTarget(p,x,$) {
  const v=p.visual;
  const value=reverseValue(p,current.live||{},x);
  if(value==null || !Number.isFinite(displayNumber(inputBy(v.write),value))) {
    updateOne(p,current.solved||{},$);
    $("#targetHint").textContent=L("请补齐有效参数并检查目标范围","Check inputs and target range");
    return;
  }
  setBound(v.write,value,true);
}
function updatePlot(p,ctx) {
  if(!hasPlot(p)) return;
  current.solved=ctx;
  eachPlot(p,(item,find)=>updateOne(item,ctx,find));
}
function updateOne(p,ctx,$) {
  const v=p.visual;
  if(v.kind==="drawing") return drawLayers(p,ctx,$);
  const x=ctx[v.value], threshold=ctx[v.threshold], f=fieldBy(p,v.value);
  const ratio=t=>Math.max(0,Math.min(1,(t??0)/v.max));
  const track=$("#metric .track");
  const marker=(sel,t)=>{
    const dot=$(sel);
    dot.style.visibility=t==null||t>v.max||t<0?"hidden":"visible";
    const pt=track.getPointAtLength(track.getTotalLength()*ratio(t));
    dot.setAttribute("cx",pt.x);dot.setAttribute("cy",pt.y);
  };
  marker(".scale .point",x);
  marker(".scale .limit",threshold);
  $("#metric").classList.toggle("over",threshold!=null&&x>threshold);
  $("#metric .progress").setAttribute("stroke-dasharray",100*ratio(x)+" 101");
  $("#metric .progress").style.visibility=ratio(x)?"visible":"hidden";
  $("#reading").textContent=caption(f,x);
  $("#threshold").textContent=threshold==null?"":fieldBy(p,v.threshold).label+" · "+caption(f,threshold)+
    (x>threshold?L(" · 已超过"," · Above limit"):"");
  $("#adjust").value=Math.round(ratio(x)*1000);
  $("#adjust").setAttribute("aria-valuetext",caption(f,x));
  const goal=$("#goalValue");
  if(document.activeElement!==goal) goal.value=x==null?"":compactNumber(displayNumber(f,f.unit==="%"?x*100:x));
  $("#targetUnit").textContent=unitText(selectedUnit(f).unit);
  $("#targetHint").textContent=targetHint(p)+" · "+caption(f,0)+" – "+caption(f,v.max);
}
