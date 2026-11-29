export type TruthTableErrorCode = 'empty' | 'length' | 'complexity' | 'variables' | 'syntax';
export class TruthTableError extends Error {
  constructor(public code: TruthTableErrorCode, public position = 1) { super(code); }
}
type Token = { value: string; position: number };
type Node = { kind: 'constant'; value: boolean } | { kind: 'variable'; name: string } | { kind: 'not'; child: Node } | { kind: 'binary'; operator: string; left: Node; right: Node };
const precedence: Record<string, number> = { '<->': 1, '->': 2, '|': 3, '||': 3, '^': 4, '&': 5, '&&': 5 };
export type TruthTable = { variables: string[]; rows: { values: boolean[]; result: boolean }[]; trueCount: number; classification: 'tautology' | 'contradiction' | 'contingency' };

export function generateTruthTable(input: string): TruthTable {
  if (input.length > 1000) throw new TruthTableError('length');
  if (!input.trim()) throw new TruthTableError('empty');
  const tokens: Token[] = [];
  for (let index = 0; index < input.length;) {
    if (/\s/.test(input[index])) { index++; continue; }
    const match = /^(?:<->|->|&&|\|\||[!&|^()]|[01]|[A-Za-z][A-Za-z0-9_]{0,15})/.exec(input.slice(index));
    if (!match) throw new TruthTableError('syntax', index + 1);
    tokens.push({ value: match[0], position: index + 1 }); index += match[0].length;
    if (tokens.length > 256) throw new TruthTableError('complexity');
  }
  let cursor = 0;
  const names = new Set<string>();
  const syntax = () => new TruthTableError('syntax', tokens[cursor]?.position ?? input.length + 1);
  function expression(minimum = 1, depth = 0): Node {
    if (depth > 32) throw new TruthTableError('complexity');
    const token = tokens[cursor++];
    if (!token) throw syntax();
    let left: Node;
    if (token.value === '!') left = { kind: 'not', child: expression(6, depth + 1) };
    else if (token.value === '(') {
      left = expression(1, depth + 1);
      if (tokens[cursor]?.value !== ')') throw syntax();
      cursor++;
    } else if (['true', 'false', '0', '1'].includes(token.value)) left = { kind: 'constant', value: token.value === 'true' || token.value === '1' };
    else if (/^[A-Za-z][A-Za-z0-9_]{0,15}$/.test(token.value)) {
      names.add(token.value);
      if (names.size > 6) throw new TruthTableError('variables');
      left = { kind: 'variable', name: token.value };
    } else throw new TruthTableError('syntax', token.position);
    while (cursor < tokens.length) {
      const operator = tokens[cursor].value, priority = Object.hasOwn(precedence, operator) ? precedence[operator] : 0;
      if (priority < minimum) break;
      cursor++;
      // Implication is right-associative; other binary operators associate left.
      const right = expression(operator === '->' ? priority : priority + 1, depth + 1);
      left = { kind: 'binary', operator, left, right };
    }
    return left;
  }
  const tree = expression();
  if (cursor !== tokens.length) throw syntax();
  const variables = [...names].sort();
  function evaluate(node: Node, assignment: Map<string, boolean>): boolean {
    if (node.kind === 'constant') return node.value;
    if (node.kind === 'variable') return assignment.get(node.name)!;
    if (node.kind === 'not') return !evaluate(node.child, assignment);
    const left = evaluate(node.left, assignment), right = evaluate(node.right, assignment);
    switch (node.operator) {
      case '&': case '&&': return left && right;
      case '|': case '||': return left || right;
      case '^': return left !== right;
      case '->': return !left || right;
      default: return left === right;
    }
  }
  const rows = Array.from({ length: 2 ** variables.length }, (_, index) => {
    const values = variables.map((_, bit) => !!(index & (1 << (variables.length - bit - 1))));
    return { values, result: evaluate(tree, new Map(variables.map((name, bit) => [name, values[bit]]))) };
  });
  const trueCount = rows.filter(row => row.result).length;
  return { variables, rows, trueCount, classification: trueCount === rows.length ? 'tautology' : trueCount === 0 ? 'contradiction' : 'contingency' };
}

export function truthTableCsv(table: TruthTable, resultLabel: string): string {
  const quote = (text: string) => `"${text.replace(/"/g, '""')}"`;
  return [ [...table.variables, resultLabel].map(quote).join(','), ...table.rows.map(row => [...row.values, row.result].map(value => value ? '1' : '0').join(',')) ].join('\r\n');
}
