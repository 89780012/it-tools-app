export type EditOperation = 'equal' | 'replace' | 'delete' | 'insert'
export type AlignmentStep = { operation: EditOperation; source: string | null; target: string | null }
export class LevenshteinError extends Error {
  constructor(public code: 'limit' | 'unicode', public field: 'source' | 'target') {
    super(code)
    this.name = 'LevenshteinError'
  }
}
function codePoints(text: string, field: 'source' | 'target') {
  // Bound allocation before splitting; a valid scalar needs at most two UTF-16 units.
  if (text.length > 512) throw new LevenshteinError('limit', field)
  const points = Array.from(text)
  if (points.length > 256) throw new LevenshteinError('limit', field)
  if (points.some(point => /^[\uD800-\uDFFF]$/.test(point))) throw new LevenshteinError('unicode', field)
  return points
}
/** Unit-cost Levenshtein over Unicode scalar values; no trimming or normalization. */
export function compareLevenshtein(source: string, target: string) {
  const a = codePoints(source, 'source'), b = codePoints(target, 'target')
  const width = b.length + 1
  const matrix = new Uint16Array((a.length + 1) * width)
  const at = (i: number, j: number) => matrix[i * width + j]
  for (let i = 0; i <= a.length; i++) matrix[i * width] = i
  for (let j = 0; j <= b.length; j++) matrix[j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    matrix[i * width + j] = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  let i = a.length, j = b.length
  const alignment: AlignmentStep[] = []
  const counts = { equal: 0, replace: 0, delete: 0, insert: 0 }
  while (i || j) {
    let step: AlignmentStep
    // Deterministic ties: diagonal (match/replacement), then deletion, then insertion.
    if (i && j && at(i, j) === at(i - 1, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      step = { operation: a[i - 1] === b[j - 1] ? 'equal' : 'replace', source: a[--i], target: b[--j] }
    } else if (i && at(i, j) === at(i - 1, j) + 1) {
      step = { operation: 'delete', source: a[--i], target: null }
    } else {
      step = { operation: 'insert', source: null, target: b[--j] }
    }
    counts[step.operation]++
    alignment.push(step)
  }
  const distance = at(a.length, b.length), longest = Math.max(a.length, b.length)
  return { distance, similarity: longest === 0 ? 1 : 1 - distance / longest, sourceLength: a.length, targetLength: b.length, counts, alignment: alignment.reverse() }
}
