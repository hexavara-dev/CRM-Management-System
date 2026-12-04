export const ROOT = "root";

/** UI representation of a location tree. Units keep their own location id. */
export type LocationNode = {
  id: string;
  persistedId?: string;
  name: string;
  level: string;
  children: LocationNode[];
};

export type FlatLocationNode = Omit<LocationNode, "children"> & { parentId: string };

export function flattenLocationTree(nodes: LocationNode[], parentId = ROOT): FlatLocationNode[] {
  return nodes.flatMap((node) => [
    { id: node.id, ...(node.persistedId ? { persistedId: node.persistedId } : {}), parentId, name: node.name, level: node.level },
    ...flattenLocationTree(node.children, node.id),
  ]);
}

export function nestLocationNodes(
  rows: Array<{ id: string; parentId: string | null; name: string; level: string }>,
  rootId: string,
): LocationNode[] {
  const byParent = new Map<string, typeof rows>();
  rows.forEach((row) => {
    const parentId = row.parentId ?? rootId;
    const siblings = byParent.get(parentId) ?? [];
    siblings.push(row);
    byParent.set(parentId, siblings);
  });

  const build = (parentId: string): LocationNode[] =>
    (byParent.get(parentId) ?? []).map((row) => ({
      id: row.id,
      persistedId: row.id,
      name: row.name,
      level: row.level,
      children: build(row.id),
    }));

  return build(rootId);
}

export function findLocation(nodes: LocationNode[], id: string): LocationNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findLocation(node.children, id);
    if (found) return found;
  }
  return undefined;
}

export function childrenOf(nodes: LocationNode[], id: string): LocationNode[] {
  return id === ROOT ? nodes : findLocation(nodes, id)?.children ?? [];
}

export function descendantsOf(nodes: LocationNode[], id: string): LocationNode[] {
  return childrenOf(nodes, id).flatMap((node) => [node, ...descendantsOf(nodes, node.id)]);
}

export function removeLocation(nodes: LocationNode[], id: string): LocationNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => ({ ...node, children: removeLocation(node.children, id) }));
}

export function addLocation(nodes: LocationNode[], parentId: string, node: LocationNode): LocationNode[] {
  if (parentId === ROOT) return [...nodes, node];
  return nodes.map((current) => current.id === parentId
    ? { ...current, children: [...current.children, node] }
    : { ...current, children: addLocation(current.children, parentId, node) });
}
