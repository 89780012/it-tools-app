export const MAX_SUBTRACTION_INPUT = 20_000
export const MAX_SUBTRACTION_LINES = 256
type Field = 'base' | 'exclude'
type Range = { start: number; end: number }

export class CidrSubtractionError extends Error {
  constructor(public readonly code: 'required' | 'inputLimit' | 'lineLimit' | 'invalid', public readonly field: Field, public readonly line = 0) {
    super(code)
    this.name = 'CidrSubtractionError'
  }
}

function merge(ranges: Range[]): Range[] {
  ranges.sort((a, b) => a.start - b.start || a.end - b.end)
  const result: Range[] = []
  for (const range of ranges) {
    const previous = result.at(-1)
    if (previous && range.start <= previous.end + 1) previous.end = Math.max(previous.end, range.end)
    else result.push({ ...range })
  }
  return result
}

function parse(input: string, field: Field) {
  if (input.length > MAX_SUBTRACTION_INPUT) throw new CidrSubtractionError('inputLimit', field)
  const lines = input.split(/\r\n|\r|\n/)
  if (lines.length > MAX_SUBTRACTION_LINES) throw new CidrSubtractionError('lineLimit', field)
  let normalized = 0
  const ranges: Range[] = []
  for (const [index, raw] of lines.entries()) {
    const text = raw.trim()
    if (!text) continue
    // Deliberately reject abbreviated, octal-looking and IPv6 addresses.
    const match = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})(?:\/(0|[1-9]\d?))?$/.exec(text)
    if (!match || match.slice(1, 5).some(octet => Number(octet) > 255) || Number(match[5] ?? 32) > 32)
      throw new CidrSubtractionError('invalid', field, index + 1)
    const value = match.slice(1, 5).reduce((sum, octet) => sum * 256 + Number(octet), 0)
    const size = 2 ** (32 - Number(match[5] ?? 32))
    const start = Math.floor(value / size) * size
    if (start !== value) normalized++
    ranges.push({ start, end: start + size - 1 })
  }
  if (!ranges.length && field === 'base') throw new CidrSubtractionError('required', field)
  return { ranges: merge(ranges), normalized }
}

function toCidrs(ranges: Range[]): string[] {
  const cidrs: string[] = []
  for (const range of ranges) {
    let start = range.start
    while (start <= range.end) {
      let bits = 0
      while (bits < 32 && start % 2 ** (bits + 1) === 0 && 2 ** (bits + 1) <= range.end - start + 1) bits++
      const address = [24, 16, 8, 0].map(shift => Math.floor(start / 2 ** shift) % 256).join('.')
      cidrs.push(`${address}/${32 - bits}`)
      start += 2 ** bits
    }
  }
  return cidrs
}

export function subtractIpv4Cidrs(baseInput: string, excludeInput: string) {
  const base = parse(baseInput, 'base'), exclude = parse(excludeInput, 'exclude')
  const remaining: Range[] = []
  let exclusionIndex = 0
  for (const range of base.ranges) {
    let cursor = range.start
    while (exclusionIndex < exclude.ranges.length && exclude.ranges[exclusionIndex].end < cursor) exclusionIndex++
    for (let index = exclusionIndex; index < exclude.ranges.length; index++) {
      const cut = exclude.ranges[index]
      if (cut.start > range.end) break
      if (cut.start > cursor) remaining.push({ start: cursor, end: cut.start - 1 })
      cursor = Math.max(cursor, cut.end + 1)
      if (cursor > range.end) break
    }
    if (cursor <= range.end) remaining.push({ start: cursor, end: range.end })
  }
  const count = (ranges: Range[]) => ranges.reduce((total, range) => total + range.end - range.start + 1, 0)
  const cidrs = toCidrs(remaining), baseCount = count(base.ranges), remainingCount = count(remaining)
  return {
    cidrs, output: cidrs.join('\n'), baseCount, remainingCount, removedCount: baseCount - remainingCount,
    blockCount: cidrs.length, normalizedCount: base.normalized + exclude.normalized,
  }
}
