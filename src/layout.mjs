// Move live nodes instead of cloning inputs. Layout references are unique.
function mountLayout(p) {
  const fields=$(".fields");
  if(p.layout){
    const leaves=new Map([["@visual",$("#plotGroup")||$(".plot,#drawing")],["@results",$(".results")],["@table",$("#ledger")]]);
    for(const el of all("[data-field]")) leaves.set(el.dataset.field,el.closest(".field"));
    function make(x) {
      if(typeof x==="string")return leaves.get(x);
      const node=document.createElement(x.kind==="fold"?"details":"div");
      node.className="ll ll-"+x.kind+(x.kind==="stack"&&x.children.every(y=>typeof y==="string"&&!y.startsWith("@"))?" fields":"");
      if(x.title) {
        const title=document.createElement(x.kind==="fold"?"summary":"strong");
        title.textContent=L(x.title,x.en);
        node.append(title);
      }
      const kids=(x.children||[]).map(make);
      if(["tabs","steps"].includes(x.kind)){
        const nav=document.createElement("div");
        nav.className="ll-nav";
        const select=i=>kids.forEach((child,j)=>{
          child.hidden=i!==j;
          nav.children[j].setAttribute("aria-pressed",i===j);
        });
        x.children.forEach((item,i)=>{
          const btn=document.createElement("button");
          btn.textContent=(x.kind==="steps"?(i+1)+". ":"")+L(item.title,item.en);
          btn.onclick=()=>select(i);nav.append(btn);
        });
        node.append(nav);select(0);
      }
      node.append(...kids);
      return node;
    }
    const container=fields.parentElement;
    const content=make(p.layout);
    container.replaceWith(content);
  }
  for(const f of p.inputs) if(f.control) mountControl(p,f);
}
function mountControl(p,f) {
  const el=$("#value-"+f.id), box=el.closest(".field"), c=f.control;
  const kind=c.kind, label=box.querySelector("label");
  if(kind==="number"||kind==="stepper"){
    el.step=c.step||(kind==="stepper"?1:"any");
    if(kind==="stepper"){
      const row=document.createElement("div");row.className="ll-nav";
      box.append(row);
      for(const n of [-1,1]){
        const b=document.createElement("button");b.textContent=n<0?"−":"+";
        b.onclick=()=>{if(!el.disabled){el.stepUp(n);el.dispatchEvent(new Event("input",{bubbles:true}));}};
        row.append(b);
      }
    }
    return;
  }
  el.type="hidden";
  const proxy=document.createElement("div");
  proxy.className="proxy";box.append(proxy);
  const add=(tag,type)=>{
    const node=document.createElement(tag);
    if(type)node.type=type;
    node.setAttribute("aria-label",f.label);
    proxy.append(node);
    if(!proxy.querySelector("[id]"))label.htmlFor=node.id="control-"+f.id;
    return node;
  };
  const send=x=>{
    el.value=x??"";
    el.dispatchEvent(new Event("input",{bubbles:true}));
  };
  if(kind==="text"){
    const input=add("input","text");input.maxLength=256;
    current.notes??={};input.value=current.notes[f.id]||"";
    input.oninput=()=>{current.notes[f.id]=input.value;};
    return;
  }
  if(c.options){
    const labels=c.options.map(o=>L(o.label,o.en));
    if(kind==="select"||kind==="search"){
      const search=kind==="search"?add("input","search"):null;
      const select=add("select");
      select.add(new Option("—",""));
      labels.forEach((name,i)=>select.add(new Option(name,String(i))));
      function filter(){
        labels.forEach((text,i)=>select.options[i+1].hidden=select.options[i+1].disabled||
          !text.toLowerCase().includes(search?.value.toLowerCase()||""));
      }
      if(search)search.oninput=filter;
      select.onchange=()=>send(select.value);
      el.sync=(x,s)=>{
        select.value=x??"";
        s.options.forEach((enabled,i)=>select.options[i+1].disabled=!enabled);
        filter();
      };
    } else {
      proxy.classList.add("ll-nav");
      const buttons=labels.map((name,i)=>{
        const b=add("button");b.textContent=name;b.setAttribute("aria-label",name);
        b.onclick=()=>send(kind==="multi"?Number(el.value)^(1<<i):i);
        return b;
      });
      el.sync=(x,s)=>buttons.forEach((b,i)=>{
        b.hidden=!s.options[i];
        b.setAttribute("aria-pressed",kind==="multi"?!!(x&(1<<i)):x===i);
      });
    }
    return;
  }
  const input=add("input",kind==="switch"?"checkbox":kind);
  if(kind==="switch")input.setAttribute("role","switch");
  const out=add("output");
  input.oninput=()=>send(kind==="switch"?Number(input.checked):kind==="color"?parseInt(input.value.slice(1),16):
    !input.value?null:input.valueAsNumber/({date:86400000,time:1000}[kind]||1));
  el.sync=(x,s)=>{
    if(kind==="range"){input.min=s.min;input.max=s.max;input.step=c.step||1;}
    if(kind==="time")input.step=1;
    if(kind==="switch")input.checked=!!x;
    else if(kind==="color")input.value="#"+(x||0).toString(16).padStart(6,"0");
    else if(x==null)input.value="";
    else if(Number.isFinite(x)&&allowedChoice(c,{},x))input.valueAsNumber=x*({date:86400000,time:1000}[kind]||1);
    out.textContent=x==null?"—":kind==="range"?String(x):"";
  };
}
function syncControls(p) {
  const ctx=Object.create(null);
  for(const f of p.inputs){
    const el=$("#value-"+f.id), c=f.control;
    if(f.solveWhen){
      const auto=ctx[f.solveWhen]===1;
      if(auto && !el.readOnly){el.manualValue=el.value;el.value="";}
      if(!auto && el.readOnly){el.value=el.manualValue??"";delete el.manualValue;}
      el.readOnly=auto;
      const edge=$('[data-edge="'+f.id+'"]');
      if(edge)edge.readOnly=auto;
      const unit=el.closest(".field").querySelector("[data-unit]");
      if(unit)unit.disabled=auto;
      const pinUnit=edge?.parentElement.querySelector("[data-unit]");
      if(pinUnit)pinUnit.disabled=auto;
    }
    let x=el.value===""?null:baseValue(f,el.value);
    if(c){
      const box=el.closest(".field"), s=controlState(f,ctx);
      if(el.autoFill&&!current.touched?.[f.id]&&s.initial==null){putBase(f,null);x=null;}
      if(!current.touched?.[f.id] && s.initial!=null && (x==null||el.autoFill)){
        putBase(f,s.initial);el.autoFill=true;x=s.initial;
      }
      box.hidden=!s.visible;
      for(const node of box.querySelectorAll("button,select,input"))node.disabled=!s.enabled||!s.visible;
      if(Number.isFinite(s.min))el.min=String(s.min);else el.removeAttribute("min");
      if(Number.isFinite(s.max))el.max=String(s.max);else el.removeAttribute("max");
      el.sync?.(x,s);
      if(el.disabled)x=null;
    }
    ctx[f.id]=x!=null&&f.unit==="%"?x/100:x;
  }
  for(const node of all("[data-linked-unit]"))node.textContent=linkedUnit(node.dataset.linkedUnit);
}
function linkedUnit(id){
  const f=fieldBy(local(active),id),el=$("#value-"+id);
  const option=el&&!el.disabled&&el.value!==""?f.control.options[Number(el.value)]:null;
  return option?L(option.label,option.en):"";
}
