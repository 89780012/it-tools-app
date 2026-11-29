import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { countSelections, CountingError } from '../combinations-permutations'

describe('combinations and permutations', () => {
  it.each([
    ['52', '5', false, '2598960', '311875200'],
    ['3', '2', true, '6', '9'],
    ['10', '3', false, '120', '720'],
    ['10', '3', true, '220', '1000'],
    ['100', '50', false, '100891344545564193334812497256', undefined],
    ['0', '0', false, '1', '1'], ['0', '0', true, '1', '1'],
    ['0', '3', false, '0', '0'], ['0', '3', true, '0', '0'],
    ['5', '0', false, '1', '1'], ['5', '0', true, '1', '1'],
    ['2', '3', false, '0', '0'], ['2', '3', true, '4', '8'],
    ['1', '1000', true, '1', '1'], ['7', '7', false, '1', '5040'],
  ] as const)('counts n=%s, k=%s, repetition=%s', (n, k, repetition, combinations, permutations) => {
    const result = countSelections(n, k, repetition)
    expect(result.combinations).toBe(combinations)
    if (permutations !== undefined) expect(result.permutations).toBe(permutations)
    expect(result).toMatchObject({ n, k, repetition })
  })

  it('agrees with enumeration of every small selection, including empty sets', () => {
    for (let n = 0; n <= 5; n++) for (let k = 0; k <= 5; k++) for (const repetition of [false, true]) {
      let ordered = 0
      const groups = new Set<string>()
      function visit(selection: number[]) {
        if (selection.length === k) { ordered++; groups.add([...selection].sort().join(',')); return }
        for (let option = 0; option < n; option++) {
          if (repetition || !selection.includes(option)) visit([...selection, option])
        }
      }
      visit([])
      expect(countSelections(String(n), String(k), repetition)).toMatchObject({ combinations: String(groups.size), permutations: String(ordered) })
    }
  })

  it('normalizes leading zeros and surrounding ASCII spaces/tabs only', () => {
    expect(countSelections(' \t00052\t ', '0005', false)).toEqual({ n: '52', k: '5', repetition: false, combinations: '2598960', permutations: '311875200' })
    expect(countSelections('0'.repeat(100), '0'.repeat(100), true).combinations).toBe('1')
    expect(countSelections(' '.repeat(98) + '2 ', '1', false).permutations).toBe('2')
  })

  // Independent reference: Python math.comb, math.perm and integer exponentiation.
  it.each([
    [false, 'ee117d178c4ad65e84e0a923f54683c11dee29dc56897faf0238b05a5394504a', 'c725a047fa943b185e82db63add93174fa920b28399f41db09690e4cd1d50732', 6000],
    [true, '4498b9a053dde3dcd163d41042d610337456c7eb7f9dc2e30a2d249aefd63476', 'cf3caf31eed38be55d900ee53f499ed59e066b9e6d0d34511c8a06ac7b39d31f', 6001],
  ] as const)('matches every digit at both maximum bounds (repetition=%s)', (repetition, combinationsHash, permutationsHash, digits) => {
    const result = countSelections('1000000', '1000', repetition)
    expect(createHash('sha256').update(result.combinations).digest('hex')).toBe(combinationsHash)
    expect(createHash('sha256').update(result.permutations).digest('hex')).toBe(permutationsHash)
    expect(result.combinations).toHaveLength(3433)
    expect(result.permutations).toHaveLength(digits)
  })

  it.each(['', ' ', '\t', '-1', '+1', '1.5', '1e3', '1,000', '1_000', '0x10', 'NaN', 'Infinity', '٢', '１', '1\n', '\n1', '1\r', '\u00a01', '1 2'])('rejects non-integers %j in either field', value => {
    for (const field of ['n', 'k'] as const) {
      try { countSelections(field === 'n' ? value : '5', field === 'k' ? value : '2', false); expect.unreachable() }
      catch (error) { expect(error).toBeInstanceOf(CountingError); expect(error).toMatchObject({ code: 'integer', field }) }
    }
  })

  it.each([
    ['1000001', '0', 'n', 'range'], ['1', '1001', 'k', 'range'],
    ['9'.repeat(100), '0', 'n', 'range'], ['1', '9'.repeat(100), 'k', 'range'],
    ['0'.repeat(101), '0', 'n', 'length'], ['0', '0'.repeat(101), 'k', 'length'],
  ])('rejects bounds n=%s, k=%s', (n, k, field, code) => {
    expect(() => countSelections(n, k, true)).toThrow(CountingError)
    try { countSelections(n, k, true) } catch (error) { expect(error).toMatchObject({ code, field }) }
  })
})
