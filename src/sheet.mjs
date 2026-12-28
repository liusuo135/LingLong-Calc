// Rows only store base-unit inputs. Shared parameters and computed fields are never copied into them.
export function parseCells(text,fields,limit) {
  if(text.length>100000) throw RangeError();
  const lines=text.replace(/\r\n?/g,"\n").replace(/\n+$/,"").split("\n");
  if(lines.length>limit) throw RangeError();
  return lines.map(line=>{
    const parts=line.split("\t");
    if(parts.length>fields.length) throw RangeError();
    return Object.fromEntries(parts.map((s,i)=>{
      const f=fields[i],raw=s.trim();
      if(!raw) return [f.id,null];
      if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) throw RangeError();
      const n=Number(raw);
      if(!Number.isFinite(n)||n<(f.min??-Infinity)||n>(f.max??Infinity)) throw RangeError();
      return [f.id,n];
    }));
  });
}
function newBook() {
  return {rows:[{}],index:0,hidden:[],open:false};
}
function sheetRender(p) {
  if(!p.table) return;
  const book=current.book, t=p.table;
  const shown=t.results.filter(k=>!book.hidden.includes(k));
  const label=k=>esc(fieldBy(p,k).label);
  const title=k=>label(k)+" "+'<span data-column-unit="'+k+'">'+esc(unitText(fieldBy(p,k).unit))+'</span>';
  const header=[...t.columns,...shown].map(k=>"<th>"+title(k)+"</th>").join("");
  const choose=t.results.map(k=>'<label><input type="checkbox" data-column="'+k+'" '+
    (shown.includes(k)?"checked":"")+">"+label(k)+"</label>").join("");
  const blank=shown.map(k=>'<td data-result="'+k+'"></td>').join("");
  const lines=book.rows.map((r,i)=>'<tr data-row="'+i+'"><td><button data-pick="'+i+'">'+(i+1)+'</button></td>'+
    t.columns.map(k=>'<td><input type="number" inputmode="decimal" step="any" data-cell="'+k+
      '" aria-label="'+(i+1)+" · "+label(k)+'" value="'+esc(r[k]??"")+'"></td>').join("")+blank+
    '<td><button data-remove="'+i+'" aria-label="'+L("删除行","Remove row")+' '+(i+1)+'">'+ico("close")+'</button></td></tr>').join("");
  const root=$("#ledger");
  root.innerHTML='<details id="book" '+(book.open?"open":"")+'><summary>'+L("明细表","Worksheet")+
    ' <small>'+book.rows.length+' / 200</small></summary><p>'+
    L("可从 Excel 粘贴数字，按表头基准单位填写。点行号切换到对应图形。","Paste numbers from Excel in the units shown. Pick a row to edit its chart.")+
    '</p><div class="sheetTools"><button class="soft" id="addRow">＋ '+L("新增行","Add row")+
    '</button><button class="soft" id="cols">'+L("增减结果列","Result columns")+
    '</button><span id="selectedRow"></span></div><div id="colMenu" hidden>'+choose+'</div>'+
    '<div class="scrollTable"><table><thead><tr><th>#</th>'+header+'<th></th></tr></thead><tbody>'+lines+
    '</tbody><tfoot><tr><th>'+L("合计","Total")+'</th>'+t.columns.map(k=>'<td data-result="'+k+'"></td>').join("")+blank+'<td></td></tr></tfoot></table></div>'+
    '<small id="bookStatus" role="status"></small><div id="rowBars"></div></details>';
  const details=$("#book");
  details.ontoggle=()=>{if(details.isConnected){book.open=details.open;remember();}};
  root.onclick=e=>{
    const button=e.target.closest("button");
    if(!button)return;
    const d=button.dataset;
    if(button.id==="cols") {$("#colMenu").hidden=!$("#colMenu").hidden;return;}
    if(button.id==="addRow") {
      if(book.rows.length>=200) return sheetError();
      book.rows.push({});book.open=true;
      sheetRender(p);pickRow(p,book.rows.length-1);
      root.querySelector("tbody tr:last-child input").focus();
    } else if(d.remove!=null) {
      const i=Number(d.remove);
      book.rows.splice(i,1);
      if(!book.rows.length) book.rows.push({});
      book.open=true;
      sheetRender(p);
      pickRow(p,Math.min(book.rows.length-1,book.index-(i<book.index?1:0)));
    } else if(d.pick!=null) pickRow(p,Number(d.pick));
  };
  root.onchange=e=>{
    const k=e.target.dataset.column;
    if(!k) return;
    book.hidden=e.target.checked?book.hidden.filter(x=>x!==k):[...book.hidden,k];
    book.open=true;sheetRender(p);$("#colMenu").hidden=false;recompute();remember();
  };
  root.oninput=e=>{
    const k=e.target.dataset.cell;
    if(!k)return;
    const i=Number(e.target.closest("tr").dataset.row);
    const x=e.target.valueAsNumber;
    book.rows[i][k]=Number.isFinite(x)?x:null;
    pickRow(p,i);
    if(e.target.validity.badInput) sheetError();
  };
  root.onpaste=e=>{
    const k=e.target.dataset.cell;
    if(!k)return;
    e.preventDefault();
    const start=Number(e.target.closest("tr").dataset.row);
    const fields=t.columns.slice(t.columns.indexOf(k)).map(id=>fieldBy(p,id));
    let patches;
    try {patches=parseCells(e.clipboardData.getData("text/plain"),fields,200-start);}
    catch {return sheetError();}
    patches.forEach((patch,i)=>{book.rows[start+i]={...book.rows[start+i],...patch};});
    book.open=true;sheetRender(p);pickRow(p,start);
  };
}
function sheetError() {
  $("#bookStatus").textContent=L("请检查数字、列数或 200 行上限。","Check numbers, column count and the 200-row limit.");
}
function pickRow(p,i) {
  const b=current.book;
  b.index=i;
  for(const k of p.table.columns) putBase(fieldBy(p,k),b.rows[i][k]);
  recompute();remember();
}
function updateSheet(p,values,valid) {
  if(!p.table)return;
  for(const node of all("[data-column-unit]")){
    const col=fieldBy(p,node.dataset.columnUnit);
    if(col.unitFrom)node.textContent=linkedUnit(col.unitFrom);
  }
  const t=p.table,b=current.book,shared={...values},r=b.rows[b.index];
  for(const k of t.columns) {
    r[k]=values[k]??null;
    delete shared[k];
    const el=$('tr[data-row="'+b.index+'"] [data-cell="'+k+'"]');
    if(el!==document.activeElement) el.value=r[k]??"";
  }
  $("#selectedRow").textContent=L("当前行 ","Row ")+(b.index+1);
  $("#bookStatus").textContent="";
  const {results,total}=sheetTotals(p,b.rows,shared,valid?solve:()=>({ctx:{}}));
  const fill=(tr,ctx)=>{
    for(const cell of tr.querySelectorAll("[data-result]")) {
      const k=cell.dataset.result;
      cell.textContent=formatMeasure(ctx[k],fieldBy(p,k)).text;
    }
  };
  all("#book tbody tr").forEach((tr,i)=>{
    tr.classList.toggle("chosen",i===b.index);
    fill(tr,results[i]);
  });
  fill($("#book tfoot"),total);
  const bar=t.results.find(k=>!b.hidden.includes(k));
  const host=$("#rowBars");
  if(!bar||b.rows.length<2||current.noPlot){host.replaceChildren();return;}
  const max=Math.max(...results.map(c=>Math.abs(c[bar]||0)))||1;
  const f=fieldBy(p,bar);
  host.innerHTML='<h4>'+esc(f.label+" "+(f.unitFrom?linkedUnit(f.unitFrom):unitText(f.unit)))+'</h4>'+results.map((c,i)=>
    '<button data-pick="'+i+'" aria-pressed="'+(b.index===i)+'"><span>#'+(i+1)+'</span>'+
    '<i><b style="width:'+(Math.abs(c[bar]||0)/max*100)+'%;background:'+(c[bar]<0?"#da715f":"var(--accent)")+'"></b></i>'+
    '<span>'+esc(formatMeasure(c[bar],f).text)+'</span></button>').join("");
}
