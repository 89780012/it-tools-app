import { describe, expect, it } from 'vitest';
import { generateTruthTable as generate, truthTableCsv, TruthTableError } from '../truth-table';
function error(input: string, code: string, position?: number) {
  try { generate(input); throw new Error('Expected rejection'); }
  catch (caught) { expect(caught).toBeInstanceOf(TruthTableError); expect((caught as TruthTableError).code).toBe(code); if (position) expect((caught as TruthTableError).position).toBe(position); }
}
describe('Boolean truth tables', () => {
  it.each([
    ['A & B', [false, false, false, true]], ['A && B', [false, false, false, true]],
    ['A | B', [false, true, true, true]], ['A || B', [false, true, true, true]],
    ['A ^ B', [false, true, true, false]], ['A -> B', [true, true, false, true]],
    ['A <-> B', [true, false, false, true]],
  ])('evaluates %s for all assignments', (input, expected) => {
    const table = generate(input); expect(table.variables).toEqual(['A', 'B']);
    expect(table.rows.map(row => row.values)).toEqual([[false,false], [false,true], [true,false], [true,true]]);
    expect(table.rows.map(row => row.result)).toEqual(expected);
    expect(table.trueCount).toBe(expected.filter(Boolean).length);
  });
  it.each(['A | !A', '(A -> B) <-> (!B -> !A)', '!(A & B) <-> (!A | !B)', 'A | B & !B <-> A', 'A ^ B & C <-> (A ^ (B & C))', 'A | B ^ C <-> (A | (B ^ C))', 'A -> B | C <-> (A -> (B | C))', '(A -> B -> C) <-> (A -> (B -> C))', '(A <-> B <-> C) <-> ((A <-> B) <-> C)'])('recognizes identity %s', input => {
    expect(generate(input).classification).toBe('tautology');
  });
  it('recognizes contradiction and contingency', () => {
    expect(generate('A & !A')).toMatchObject({ trueCount: 0, classification: 'contradiction' });
    expect(generate('!A')).toMatchObject({ trueCount: 1, classification: 'contingency' });
    expect(generate('(A -> B) -> C').rows.map(row => row.result)).not.toEqual(generate('A -> B -> C').rows.map(row => row.result));
  });
  it.each([['true', true], ['false', false], ['1', true], ['0', false], ['!0 & 1', true]] as const)('makes one row for constant %s', (input, expected) => {
    expect(generate(input)).toMatchObject({ variables: [], rows: [{ values: [], result: expected }], trueCount: expected ? 1 : 0 });
  });
  it('uses case-sensitive ASCII identifiers, repeats names once and safely handles object-property names', () => {
    expect(generate('z | A | a | z | abc_123').variables).toEqual(['A', 'a', 'abc_123', 'z']);
    expect(generate('constructor | toString').variables).toEqual(['constructor', 'toString']);
    error('A constructor B', 'syntax', 3);
    expect(generate('TRUE').variables).toEqual(['TRUE']);
    expect(generate('abcdefghijklmnop').variables).toEqual(['abcdefghijklmnop']);
    error('abcdefghijklmnopq', 'syntax', 17);
  });
  it.each(['A B', 'A + B', 'A &&& B', 'A ||', '(A', 'A)', '()', 'A -> -> B', 'A <=> B', '2', '01', '变量', '_A', 'A;alert(1)', 'A ? B : C', 'A == B'])('rejects invalid expression %s', input => error(input, 'syntax'));
  it('reports useful positions including missing operands at EOF', () => {
    error('A + B', 'syntax', 3); error('A &', 'syntax', 4); error('(A', 'syntax', 3);
    error('   ', 'empty');
  });
  it('enforces variable, length, token and recursive parsing bounds', () => {
    const table = generate('A | B | C | D | E | F');
    expect(table.rows).toHaveLength(64); expect(table.trueCount).toBe(63);
    error('A | B | C | D | E | F | G', 'variables');
    expect(generate(' '.repeat(999) + '1').classification).toBe('tautology');
    error(' '.repeat(1000) + '1', 'length');
    expect(generate('!'.repeat(32) + 'A').rows[0].result).toBe(false);
    error('!'.repeat(33) + 'A', 'complexity');
    expect(generate('('.repeat(32) + 'A' + ')'.repeat(32)).rows).toHaveLength(2);
    error('('.repeat(33) + 'A' + ')'.repeat(33), 'complexity');
    expect(generate('!' + Array(128).fill('A').join('|')).rows).toHaveLength(2);
    error('!!' + Array(128).fill('A').join('|'), 'complexity');
  });
  it('exports every assignment with CRLF, escaping the localized header', () => {
    expect(truthTableCsv(generate('A ^ B'), 'Result')).toBe('"A","B","Result"\r\n0,0,0\r\n0,1,1\r\n1,0,1\r\n1,1,0');
    expect(truthTableCsv(generate('true'), 'A "result", yes')).toBe('"A ""result"", yes"\r\n1');
  });
});
