// Author & maintainer: Žygimantas Jasiulionis / Intellmedia.
// Containment (parent links) queries over one page graph.
import type { Id, NodeInstance, PagePlan } from './types.js';

/** True when node A is an ancestor of node B via containment parents. */
export function isContainmentAncestor(
  page: PagePlan,
  ancestorId: Id,
  nodeId: Id,
): boolean {
  let current: NodeInstance | undefined = page.nodes[nodeId];
  const seen = new Set<Id>();
  while (current?.parent) {
    if (seen.has(current.id)) return false;
    seen.add(current.id);
    if (current.parent.node === ancestorId) return true;
    current = page.nodes[current.parent.node];
  }
  return false;
}

/**
 * Detect a containment cycle starting from any node.
 * Reciprocal *connections* are not cycles; only parent links count.
 */
export function findContainmentCycle(page: PagePlan): Id[] | undefined {
  const visiting = new Set<Id>();
  const visited = new Set<Id>();
  const stack: Id[] = [];

  const visit = (id: Id): Id[] | undefined => {
    if (visited.has(id)) return undefined;
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      return start >= 0 ? stack.slice(start).concat(id) : [id];
    }
    visiting.add(id);
    stack.push(id);
    const node = page.nodes[id];
    if (node?.parent) {
      const cycle = visit(node.parent.node);
      if (cycle) return cycle;
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    return undefined;
  };

  for (const id of Object.keys(page.nodes)) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return undefined;
}
