import { describe, expect, it } from 'vitest';
import { sortDependencies, DependencyError, DEPENDENCY_EXAMPLE } from '../dependency-sorter';

const sort = (value: Record<string, string[]>) => sortDependencies(JSON.stringify(value));
function error(source: string, code: string) {
  expect(() => sortDependencies(source)).toThrowError(DependencyError);
  try { sortDependencies(source); } catch (caught) { expect((caught as DependencyError).code).toBe(code); }
}
describe('dependency graph sorting', () => {
  it('places prerequisites before tasks and separates parallel rounds', () => {
    expect(sortDependencies(DEPENDENCY_EXAMPLE)).toEqual({ nodes: 5, edges: 5, order: ['install', 'compile', 'bundle', 'test', 'deploy'], layers: [['install'], ['compile'], ['bundle', 'test'], ['deploy']], cycle: null });
  });
  it('uses deterministic code-unit ordering across input orders and disconnected components', () => {
    const a = sort({ z: ['A'], a: [], A: [], 'é': [], '10': [], '2': [] });
    expect(a.layers).toEqual([['10', '2', 'A', 'a', 'é'], ['z']]);
    expect(sort({ '2': [], '10': [], 'é': [], A: [], a: [], z: ['A'] })).toEqual(a);
  });
  it('preserves names, treats case distinctly and deduplicates prerequisites', () => {
    expect(sort({ app: [' lib ', ' lib ', 'Lib'], ' lib ': [], Lib: [] })).toMatchObject({ edges: 2, order: [' lib ', 'Lib', 'app'] });
  });
  it('handles prototype-like keys without inherited members', () => {
    expect(sortDependencies('{"__proto__":[],"constructor":["__proto__"],"toString":["constructor"]}').order).toEqual(['__proto__', 'constructor', 'toString']);
    error('{"x":["toString"]}', 'missing');
  });
  it('handles punctuation, escaped quotes and braces in names', () => {
    expect(sort({ 'x":': [], 'a[]{}\\': ['x":'], '你好🌍': ['a[]{}\\'] }).order).toEqual(['x":', 'a[]{}\\', '你好🌍']);
  });
  it('reports a self-cycle without a partial order', () => {
    expect(sort({ independent: [], task: ['task'] })).toEqual({ nodes: 2, edges: 1, order: null, layers: null, cycle: ['task', 'task'] });
  });
  it('finds a closed prerequisite cycle, excluding upstream and downstream nodes', () => {
    expect(sort({ a: ['b'], b: ['c'], c: ['b'], d: ['a'], independent: [] }).cycle).toEqual(['b', 'c', 'b']);
  });
  it('chooses a cycle deterministically when several exist', () => {
    expect(sort({ z: ['z'], b: ['a'], a: ['b'] }).cycle).toEqual(['a', 'b', 'a']);
  });
  it('returns precise missing prerequisites', () => {
    try { sort({ app: ['missing'] }); throw new Error('expected failure'); }
    catch (caught) { expect(caught).toMatchObject({ code: 'missing', detail: '"app" → "missing"' }); }
  });
  it.each(['', '{', '{"x":[],}', '{/*x*/"x":[]}', '{"x":["a"],"a":[]} garbage'])('rejects malformed JSON: %s', source => error(source, 'json'));
  it.each(['null', '[]', '1', '"x"', '{"x":null}', '{"x":1}', '{"x":[1]}', '{"x":[true]}', '{"x":{}}', '{"x":[[]]}'])('rejects invalid graph shapes: %s', source => error(source, 'shape'));
  it.each(['{"x":[],"x":[]}', '{"x":[],"\\u0078":["x"]}'])('rejects duplicate or escaped-equivalent keys: %s', source => error(source, 'duplicate'));
  it.each(['', '   ', '\t', '\n', '\u0000', '\u007f', '\u0085', 'x'.repeat(101), '🌍'.repeat(51)])('rejects invalid task names: %s', name => {
    error(JSON.stringify({ [name]: [] }), 'name');
    error(JSON.stringify({ task: [name] }), 'name');
  });
  it('accepts exactly 100 UTF-16 units in a name', () => {
    expect(sort({ ['🌍'.repeat(50)]: [] }).nodes).toBe(1);
  });
  it('accepts the input length boundary and rejects one extra unit', () => {
    const source = '{"x":[]}';
    expect(sortDependencies(source.padEnd(50_000)).nodes).toBe(1);
    error(source.padEnd(50_001), 'inputLimit');
  });
  it('rejects empty graphs and more than 200 tasks', () => {
    error('{}', 'nodes');
    error(JSON.stringify(Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`n${i}`, []]))), 'nodes');
  });
  it('processes a 200-task chain and a cycle at the maximum depth', () => {
    const graph = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`n${i}`, i ? [`n${i - 1}`] : []]));
    const result = sort(graph);
    expect(result.layers).toHaveLength(200);
    expect(result.order?.[199]).toBe('n199');
    graph.n0 = ['n199'];
    expect(sort(graph).cycle).toHaveLength(201);
  });
  it('caps references before deduplication and reports unique edge counts', () => {
    expect(sort({ a: [], b: Array(2000).fill('a') })).toMatchObject({ nodes: 2, edges: 1, order: ['a', 'b'] });
    error(JSON.stringify({ a: [], b: Array(2001).fill('a') }), 'edges');
  });
  it('rejects deep input before parsing without overflowing the stack', () => {
    error('['.repeat(10_000), 'shape');
  });
  it('satisfies dependency and earliest-layer invariants on many generated DAGs', () => {
    for (let seed = 0; seed < 30; seed++) {
      const graph: Record<string, string[]> = {};
      for (let i = 29; i >= 0; i--) graph[`n${i}`] = Array.from({ length: i }, (_, j) => j).filter(j => (j * 13 + i * 7 + seed) % 5 === 0).map(j => `n${j}`);
      const result = sort(graph), level = new Map(result.layers!.flatMap((layer, i) => layer.map(name => [name, i] as const)));
      expect(new Set(result.order).size).toBe(30);
      for (const [name, deps] of Object.entries(graph)) {
        expect(level.get(name)).toBe(deps.length ? 1 + Math.max(...deps.map(dep => level.get(dep)!)) : 0);
        for (const dep of deps) expect(result.order!.indexOf(dep)).toBeLessThan(result.order!.indexOf(name));
      }
    }
  });
});
