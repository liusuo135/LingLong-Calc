export function validPath(path, table=taxonomy) {
  const [a,b]=path.split("/");
  return Object.hasOwn(table,a) && !!b && Object.hasOwn(table[a].children,b);
}
