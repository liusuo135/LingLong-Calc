// Units belong to a plugin field. Preserve the unrounded value across display changes.
function selectedUnit(f) {return unitChoice(f,current.units[f.id]);}
const baseUnit = f=>unitChoice(f,f.unit);
function unitText(u) {return u==="倍" ? L("倍","×") : u;}
function picker(f) {
  if(f.unitFrom)return '<span data-linked-unit="'+f.unitFrom+'"></span>';
  if (!f.units) return esc(unitText(f.unit));
  return '<select class="unit" data-unit="'+f.id+'" aria-label="'+esc(f.label+L(" 单位"," unit"))+'">'+
    [baseUnit(f),...f.units].map(u=>'<option value="'+esc(u.unit)+'" '+
    (selectedUnit(f).unit===u.unit?"selected":"")+'>'+esc(unitText(u.unit))+'</option>').join("")+'</select>';
}
function baseValue(f, value) {
  return current.exact[f.id] ?? convertUnit(Number(value),selectedUnit(f),baseUnit(f));
}
function displayNumber(f,x) {return convertUnit(x,baseUnit(f),selectedUnit(f));}
function measure(x,f,compact=false) {
  const value=x==null?null:displayNumber(f,f.unit==="%"?x*100:x);
  return formatMeasure(value,{...f,unit:""},compact);
}
function compactNumber(x) {
  return Math.abs(x)<0.01?Number(x.toPrecision(3)):Number(x.toFixed(2));
}
function putBase(f,value,compact=false) {
  const el=$('[data-field="'+f.id+'"]');
  if(f.solveWhen){el.readOnly=false;delete el.manualValue;}
  if (value==null) {el.value="";delete current.exact[f.id];return;}
  current.exact[f.id]=value;
  const shown=displayNumber(f,value);
  el.value=String(compact?compactNumber(shown):shown);
}
function changeUnit(select) {
  const id=select.dataset.unit, f=[...active.inputs,...active.outputs].find(row=>row.id===id);
  const el=$('[data-field="'+id+'"]');
  const value=el?.value ? baseValue(f,el.value) : null;
  if (value!=null && !Number.isFinite(convertUnit(value,baseUnit(f),unitChoice(f,select.value)))) {
    select.value=selectedUnit(f).unit;return toast(L("超出范围","Out of range"));
  }
  current.units[id]=select.value;
  setting(active.id,{units:{...current.units}});
  if (el) putBase(f,value);
  all('[data-unit="'+id+'"]').forEach(e=>e.value=select.value);
  recompute();remember();save();
}

const online=p=>p?.network && p.network.mode!=="offline";
function networkLabel(n) {
  return n.mode==="required"?L("必须联网","Internet required"):L("可选联网","Optional internet");
}
function globe(p) {
  if(!online(p)) return "";
  const n=p.network;
  return '<span data-net-id="'+esc(p.id)+'" class="globe '+n.mode+'" role="img" aria-label="'+networkLabel(n)+'" title="'+
    esc(networkLabel(n)+" · "+L(n.purpose,n.purposeEn))+'">'+ico("world")+'</span>';
}
function networkNote(p,interactive=false) {
  if(!online(p)) return "";
  const n=p.network;
  return '<div class="netNote">'+globe(p)+esc(networkLabel(n)+" · "+L(n.purpose,n.purposeEn))+
    '<br><small>'+esc(n.url)+" · "+n.ttl+" s</small>"+
    (interactive?btn("requestData",L("获取数据","Fetch data"),"world","soft")+'<small id="fresh"></small>':"")+"</div>";
}
function networkStatus() {
  if(!online(active)) return true;
  const n=active.network, at=current.fetched;
  const valid=at && Date.now()-at<n.ttl*1000;
  $("#fresh").textContent=at?(valid?L("更新于 ","Updated "):L("数据已过期 ","Expired "))+new Date(at).toLocaleString() :
    n.mode==="optional"?L("可手动填写","Manual entry available"):L("请先获取数据","Fetch data first");
  return valid || n.mode==="optional";
}
async function networkAction(confirm) {
  if (!online(active)) return;
  if(!confirm) return pop(L("允许本次联网？","Allow one request?"),networkNote(active)+
    "<p>"+L("仅获取上述公开 JSON。对方会看到你的 IP，不发送计算输入或凭据。","Fetch public JSON once. The host sees your IP. No calculator data or credentials are sent.")+
    "</p>"+btn("allowData",L("仅允许一次","Allow once"),"","primary"));
  const t=current, p=active, n=p.network, f=p.inputs.find(f=>f.id===n.field);
  const token=t.request=Symbol();
  dialog.close();
  try {
    let result=decodeJSON(await fetchBytes(n.url,131072));
    for (const k of n.path) {must(result!=null && own(result,k));result=result[k];}
    must(Number.isFinite(result) && result>=(f.min??-Infinity) && result<=(f.max??Infinity));
    if (t!==current || active!==p || token!==t.request) return;
    must(Number.isFinite(displayNumber(f,result)));
    putBase(f,result);
    t.fetched=Date.now();
    recompute();remember();
    setTimeout(()=>{if(current===t && active===p) recompute();},n.ttl*1000+50);
  } catch {toast(L("数据获取失败，保留原值","Could not fetch data. Previous value kept."));}
}

function fileInfo(p,detail=false) {
  if(!p.files?.length)return "";
  const types={paste:L("表格粘贴","Paste cells"),import:L("文件导入","Import"),
    template:L("模板下载","Template"),export:L("结果导出","Export")};
  const label=p.files.map(k=>types[k]+(k==="paste"?"":L("（待支持）"," (planned)"))).join(" · ");
  const badge='<span class="fileBadge" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+ico("document")+'</span>';
  return detail?"<p>"+badge+" "+esc(label)+"</p>":badge;
}
