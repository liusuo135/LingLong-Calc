export function validPath(path, table=taxonomy) {
  const [a,b]=path.split("/");
  return Object.hasOwn(table,a) && !!b && Object.hasOwn(table[a].children,b);
}

// A category exists independently of any catalog subscription. Keep full paths
// as keys, including intermediate nodes contributed by third-party catalogs.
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
    for (const child of Object.keys(group.children)) add(name, child);
  }
  for (const item of items) {
    for (const path of item.paths) {
      let key = "";
      for (const part of path.split("/")) {
        key = add(key, part);
        index.get(key).ids.add(item.id);
      }
    }
  }
  return index;
}
