import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { generatePairwiseTests, pairwiseExample, pairwiseJson, pairwiseLimits } from '../pairwise-test-generator'

function matrix(source: string) {
  const result = generatePairwiseTests(source)
  if (!result.ok) throw new Error(JSON.stringify(result.issue))
  return result.report
}

function parameters(counts: number[]) {
  return counts.map((count, index) => Array.from({ length: count }, (_, value) => `P${index}-${value}`))
}

function checkCoverage(counts: number[]) {
  const values = parameters(counts)
  const source = values.map((group, index) => `P${index}: ${group.join(' | ')}`).join('\n')
  const result = matrix(source)
  const covered = new Set<string>()
  for (const row of result.cases) {
    expect(row).toHaveLength(counts.length)
    for (const [left, a] of row.entries()) {
      expect(values[left]).toContain(a)
      for (const b of row.slice(left + 1)) covered.add(`${a},${b}`)
    }
  }
  const expected = new Set(values.flatMap((group, index) =>
    group.flatMap(a => values.slice(index + 1).flatMap(other => other.map(b => `${a},${b}`))),
  ))
  expect(covered).toEqual(expected)
  expect(result.pairCount).toBe(expected.size)
  expect(result.fullCount).toBe(counts.reduce((product, count) => product * count, 1))
  expect(new Set(result.cases.map(row => row.join(','))).size).toBe(result.cases.length)
  return result
}

describe('Pairwise test matrix', () => {
  it('includes all combinations for two parameters and covers the example with fewer than 36 cases', () => {
    expect(checkCoverage([2, 3]).cases).toHaveLength(6)
    const example = matrix(pairwiseExample)
    expect(example.parameters).toEqual(['Browser', 'OS', 'Locale', 'Theme'])
    expect(example.pairCount).toBe(37)
    expect(example.fullCount).toBe(36)
    expect(example.cases.length).toBeLessThan(example.fullCount)
    expect(matrix(pairwiseExample)).toEqual(example)
  })

  it('covers every pair for varied parameter and value counts', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 2, max: 7 }), { minLength: 2, maxLength: 7 }), counts => {
      checkCoverage(counts)
    }), { numRuns: 35, seed: 226 })
  })

  it('covers all pairs at both maximum dimensions without enumerating all combinations', () => {
    const result = checkCoverage(Array(12).fill(12))
    expect(result.pairCount).toBe(9_504)
    expect(result.fullCount).toBe(8_916_100_448_256)
    expect(result.cases.length).toBeLessThanOrEqual(result.pairCount)
  })

  it('preserves Unicode, spaces inside values and string values in a JSON array', () => {
    const result = matrix(' __proto__: 漢字 | 😀\r\n\r\n Size: 001 | size:  two\r')
    expect(result.parameters).toEqual(['__proto__', 'Size'])
    expect(JSON.parse(pairwiseJson(result))).toEqual([
      { ['__proto__']: '漢字', Size: '001' }, { ['__proto__']: '漢字', Size: 'size:  two' },
      { ['__proto__']: '😀', Size: '001' }, { ['__proto__']: '😀', Size: 'size:  two' },
    ])
    expect(matrix('A: x | X\na: y | Y').cases).toHaveLength(4)
  })

  it.each([
    ['   \n', { code: 'parameterCount' }],
    ['A: 1 | 2', { code: 'parameterCount' }],
    [Array.from({ length: 13 }, (_, index) => `P${index}: x | y`).join('\n'), { code: 'parameterCount' }],
    ['A: x | y\n\nB x | y', { code: 'definition', line: 3 }],
    ['A: x | y\n: x | y', { code: 'definition', line: 2 }],
    ['A: x | y\nB: x', { code: 'valueCount', line: 2 }],
    [`A: x | y\nB: ${Array.from({ length: 13 }, (_, index) => index).join('|')}`, { code: 'valueCount', line: 2 }],
    ['A: x | y\n\nB: x || y', { code: 'emptyValue', line: 3 }],
    ['A: x | y\n  A : x | y', { code: 'duplicateParameter', line: 2 }],
    ['A: x | y\nB: x | x ', { code: 'duplicateValue', line: 2 }],
    [`A: x | y\nB: ${'😀'.repeat(51)} | x`, { code: 'labelLimit', line: 2 }],
    [' '.repeat(pairwiseLimits.input + 1), { code: 'inputLimit' }],
  ])('reports invalid input with its original line where applicable (%#)', (source, issue) => {
    expect(generatePairwiseTests(source)).toEqual({ ok: false, issue })
  })

  it('accepts names and input exactly at their UTF-16 limits', () => {
    const name = '漢'.repeat(pairwiseLimits.label)
    const value = '😀'.repeat(pairwiseLimits.label / 2)
    const input = `${name}: ${value} | B\nC: C | D\n`.padEnd(pairwiseLimits.input, ' ')
    expect(matrix(input).cases).toHaveLength(4)
  })
})
