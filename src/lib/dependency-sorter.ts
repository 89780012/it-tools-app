export type DependencyErrorCode = 'inputLimit' | 'json' | 'shape' | 'duplicate' | 'name' | 'nodes' | 'edges' | 'missing';
export class DependencyError extends Error {
  constructor(public code: DependencyErrorCode, public detail = '') { super(code); }
}
export type DependencyResult = {
  nodes: number;
  edges: number;
  order: string[] | null;
  layers: string[][] | null;
  cycle: string[] | null;
};
export const DEPENDENCY_EXAMPLE = JSON.stringify({ deploy: ['test', 'bundle'], test: ['compile'], bundle: ['compile'], compile: ['install'], install: [] }, null, 2);

/** Each object member lists prerequisites, not dependents. All ties use UTF-16
 * code-unit order, independent of the browser locale. No task is executed. */
export function sortDependencies(source: string): DependencyResult {
  if (source.length > 50_000) throw new DependencyError('inputLimit');
  // Reject deeply nested documents before JSON.parse. Valid graphs have depth 2.
  let quoted = false, escaped = false, depth = 0;
  for (const char of source) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '{' || char === '[') { if (++depth > 2) throw new DependencyError('shape'); }
    else if (char === '}' || char === ']') depth--;
  }
  let value: unknown;
  try { value = JSON.parse(source); } catch { throw new DependencyError('json'); }
  if (!value || Array.isArray(value) || typeof value !== 'object' || Object.values(value).some(deps => !Array.isArray(deps) || deps.some(dep => typeof dep !== 'string'))) throw new DependencyError('shape');
  // JSON.parse silently overwrites duplicate keys. Check the original tokens,
  // including escaped spellings; graph values can contain only string arrays.
  const keys = new Set<string>();
  for (const match of source.matchAll(/"(?:[^"\\]|\\.)*"/g)) {
    if (!/^[\x20\t\r\n]*:/.test(source.slice(match.index + match[0].length))) continue;
    const key = JSON.parse(match[0]) as string;
    if (keys.has(key)) throw new DependencyError('duplicate', JSON.stringify(key));
    keys.add(key);
  }
  const names = Object.keys(value).sort();
  if (!names.length || names.length > 200) throw new DependencyError('nodes');
  const validName = (name: string) => name.trim().length > 0 && name.length <= 100 && !/[\x00-\x1f\x7f-\x9f]/.test(name);
  const graph = new Map<string, string[]>();
  let references = 0;
  for (const name of names) {
    const deps = (value as Record<string, string[]>)[name];
    if (!validName(name) || deps.some(dep => !validName(dep))) throw new DependencyError('name');
    references += deps.length;
    if (references > 2000) throw new DependencyError('edges');
    graph.set(name, [...new Set(deps)].sort());
  }
  for (const [name, deps] of graph) for (const dep of deps) {
    if (!graph.has(dep)) throw new DependencyError('missing', `${JSON.stringify(name)} → ${JSON.stringify(dep)}`);
  }
  return orderDependencyGraph(graph);
}

/** Order a validated graph whose keys and prerequisite lists are unique.
 * Every prerequisite must also be a key in the graph. */
export function orderDependencyGraph(graph: ReadonlyMap<string, readonly string[]>): DependencyResult {
  const names = [...graph.keys()].sort();
  const pending = new Map(names.map(name => [name, graph.get(name)!.length]));
  const dependents = new Map(names.map(name => [name, [] as string[]]));
  let edges = 0;
  for (const [name, deps] of graph) for (const dep of deps) { dependents.get(dep)!.push(name); edges++; }
  const order: string[] = [], layers: string[][] = [];
  let ready = names.filter(name => pending.get(name) === 0);
  while (ready.length) {
    layers.push(ready); order.push(...ready);
    const next: string[] = [];
    for (const name of ready) for (const dependent of dependents.get(name)!) {
      const remaining = pending.get(dependent)! - 1;
      pending.set(dependent, remaining);
      if (!remaining) next.push(dependent);
    }
    ready = next.sort();
  }
  if (order.length === names.length) return { nodes: names.length, edges, order, layers, cycle: null };
  const state = new Map<string, number>(), stack: string[] = [];
  let cycle: string[] | null = null;
  function visit(name: string): boolean {
    state.set(name, 1); stack.push(name);
    for (const dep of graph.get(name)!) {
      if (state.get(dep) === 1) { cycle = [...stack.slice(stack.indexOf(dep)), dep]; return true; }
      if (!state.has(dep) && visit(dep)) return true;
    }
    stack.pop(); state.set(name, 2); return false;
  }
  for (const name of names) if (!state.has(name) && visit(name)) break;
  return { nodes: names.length, edges, order: null, layers: null, cycle };
}
