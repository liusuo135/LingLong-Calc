export function validPath(path, table=taxonomy) {
  const parts=path.split("/");
  if(parts.length<2||parts.length>3)return false;
  for(const name of parts){
    if(!table||!Object.hasOwn(table,name))return false;
    table=table[name].children;
  }
  return true;
}
export function verifyRegistry(reg) {
  const {groups,icons}=reg, ids=new Set();
  if(!groups?.["其他"]||!icons||Object.keys(icons).length>4096)throw Error("Invalid registry");
  for(const path of Object.values(icons))
    if(typeof path!=="string"||!/^M[MLHVCSQTAZmlhvcsqtaz0-9., +\-]{1,2000}$/.test(path))throw Error("Invalid icon");
  function walk(map,depth){
    if(depth>3||Array.isArray(map)||!map||typeof map!=="object")throw Error("Invalid depth");
    for(const [name,node] of Object.entries(map)){
      if(!name.trim()||name.includes("/")||name.length>80||typeof node.id!=="string"||
        !/^[a-z0-9_.-]+$/i.test(node.id)||ids.has(node.id)||ids.size>=4096||
        typeof node.en!=="string"||node.en.length>100||typeof node.icon!=="string"||
        !Object.hasOwn(icons,node.icon)||(depth===1&&!/^#[0-9a-f]{6}$/i.test(node.color)))throw Error("Invalid category "+name);
      ids.add(node.id);
      if(depth===1||node.children)walk(node.children,depth+1);
    }
  }
  walk(groups,1);
  return reg;
}
export function categoryIndex(table, items) {
  const index = new Map([["", { children: [], ids: new Set() }]]);
  function add(parent, label) {
    const key = parent ? parent + "/" + label : label;
    if (!index.has(key)) {
      index.set(key, { children: [], ids: new Set() });
      index.get(parent).children.push(key);
    }
    return key;
  }
  for (const [name, group] of Object.entries(table)) {
    add("", name);
    for (const [child,node] of Object.entries(group.children)) {
      const parent=add(name,child);
      for(const leaf of Object.keys(node.children||{})) add(parent,leaf);
    }
  }
  for (const item of items) {
    for (const path of item.paths) {
      if(!validPath(path,table))continue;
      let key = "";
      for (const part of path.split("/")) {
        key = add(key, part);
        index.get(key).ids.add(item.id);
      }
    }
  }
  return index;
}
