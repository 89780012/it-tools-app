import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { compareLevenshtein, LevenshteinError } from '../levenshtein'

function replay(source: string, target: string) {
  const result = compareLevenshtein(source, target)
  expect(result.alignment.map(step => step.source ?? '').join('')).toBe(source)
  expect(result.alignment.map(step => step.target ?? '').join('')).toBe(target)
  expect(result.alignment.filter(step => step.operation !== 'equal')).toHaveLength(result.distance)
  const counts = { equal: 0, replace: 0, delete: 0, insert: 0 }
  for (const step of result.alignment) {
    counts[step.operation]++
    if (step.operation === 'equal') expect(step.source).toBe(step.target)
    if (step.operation === 'replace') { expect(step.source).not.toBe(step.target); expect(step.source).not.toBeNull(); expect(step.target).not.toBeNull() }
    if (step.operation === 'delete') { expect(step.source).not.toBeNull(); expect(step.target).toBeNull() }
    if (step.operation === 'insert') { expect(step.source).toBeNull(); expect(step.target).not.toBeNull() }
  }
  expect(result.counts).toEqual(counts)
  expect(result.distance).toBe(counts.insert + counts.delete + counts.replace)
  expect(result.similarity).toBeGreaterThanOrEqual(0)
  expect(result.similarity).toBeLessThanOrEqual(1)
  return result
}
// Small exhaustive recursive definition, independent of the production matrix/backtracking.
function reference(a: string[], b: string[]): number {
  if (!a.length) return b.length
  if (!b.length) return a.length
  return Math.min(reference(a.slice(1), b) + 1, reference(a, b.slice(1)) + 1, reference(a.slice(1), b.slice(1)) + (a[0] === b[0] ? 0 : 1))
}
describe('Unicode Levenshtein comparison', () => {
  it.each([
    ['', '', 0], ['', 'abc', 3], ['abc', '', 3], ['same', 'same', 0],
    ['kitten', 'sitting', 3], ['Saturday', 'Sunday', 3], ['flaw', 'lawn', 2],
    ['ab', 'ba', 2], ['ABC', 'abc', 3], [' a\n', 'a', 2],
    ['😀', '😃', 1], ['😀', '', 1], ['e\u0301', 'é', 2], ['👩‍💻', '', 3],
    ['中文', '中间文', 1], ['\u0000', '\n', 1],
  ])('compares %j to %j with distance %i', (a, b, distance) => {
    expect(replay(a, b).distance).toBe(distance)
  })
  it('provides the expected example alignment and score', () => {
    const result = replay('kitten', 'sitting')
    expect(result.counts).toEqual({ equal: 4, replace: 2, delete: 0, insert: 1 })
    expect(result.similarity).toBeCloseTo(4 / 7)
    expect(result.sourceLength).toBe(6); expect(result.targetLength).toBe(7)
    expect(compareLevenshtein('', '').similarity).toBe(1)
    expect(compareLevenshtein('', 'a').similarity).toBe(0)
  })
  it('resolves equal-cost paths deterministically', () => {
    expect(compareLevenshtein('ab', 'ba').alignment).toEqual([
      { operation: 'replace', source: 'a', target: 'b' },
      { operation: 'replace', source: 'b', target: 'a' },
    ])
  })
  it('accepts exactly 256 code points, including astral scalars', () => {
    expect(replay('😀'.repeat(256), 'x'.repeat(256)).distance).toBe(256)
    expect(replay('', '😀'.repeat(256)).targetLength).toBe(256)
    expect(replay('a'.repeat(256), 'a'.repeat(256)).distance).toBe(0)
  })
  it.each(['source', 'target'] as const)('rejects oversize and malformed %s with the field identified', field => {
    for (const [value, code] of [['a'.repeat(257), 'limit'], ['😀'.repeat(257), 'limit'], ['x'.repeat(10000), 'limit'], ['\ud800', 'unicode'], ['\udfff', 'unicode'], ['x\ud800y', 'unicode']]) {
      try { compareLevenshtein(field === 'source' ? value : '', field === 'target' ? value : ''); throw new Error('accepted invalid input') }
      catch (error) { expect(error).toBeInstanceOf(LevenshteinError); expect(error).toMatchObject({ field, code }) }
    }
  })
  it('agrees with a recursive definition and preserves every input scalar', () => {
    const text = fc.array(fc.constantFrom('a', 'b', '😀', '\n', '́'), { maxLength: 4 }).map(points => points.join(''))
    fc.assert(fc.property(text, text, (a, b) => {
      expect(replay(a, b).distance).toBe(reference(Array.from(a), Array.from(b)))
      expect(compareLevenshtein(a, b).distance).toBe(compareLevenshtein(b, a).distance)
    }), { numRuns: 150 })
  })
  it('satisfies the triangle inequality over mixed Unicode strings', () => {
    const text = fc.array(fc.constantFrom('a', 'b', '中', '😀'), { maxLength: 15 }).map(points => points.join(''))
    fc.assert(fc.property(text, text, text, (a, b, c) => {
      expect(compareLevenshtein(a, c).distance).toBeLessThanOrEqual(compareLevenshtein(a, b).distance + compareLevenshtein(b, c).distance)
    }), { numRuns: 100 })
  })
})
