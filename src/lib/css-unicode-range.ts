export const MAX_SAMPLE_LENGTH = 100_000
export const MAX_RANGE_LIST_LENGTH = 20_000

export const unicodeRangeExample = {
  sample: 'Café 世界😀',
  ranges: 'U+0041-005A, U+00E?',
}

type Interval = { start: number; end: number }
type RangeError =
  | { field: 'sample'; code: 'empty' | 'sampleTooLong' | 'invalidText' }
  | { field: 'ranges'; code: 'listTooLong' }
  | { field: 'ranges'; code: 'invalidRange'; item: number }

type RangeResult =
  | { error: RangeError }
  | { declaration: string; codePoints: number; rangeCount: number }

const maxCodePoint = 0x10ffff
const cssWhitespace = /^[\t\n\f\r ]+|[\t\n\f\r ]+$/g
const unicodeWhitespace = /\p{White_Space}/u

function parseRange(value: string): Interval | undefined {
  const bounds = /^U\+([\da-f]{1,6})(?:-([\da-f]{1,6}))?$/i.exec(value)
  let start: number
  let end: number
  if (bounds) {
    start = Number.parseInt(bounds[1], 16)
    end = bounds[2] ? Number.parseInt(bounds[2], 16) : start
  } else {
    const wildcard = /^U\+([\da-f]*\?+)$/i.exec(value)?.[1]
    if (!wildcard || wildcard.length > 6) return
    start = Number.parseInt(wildcard.replaceAll('?', '0'), 16)
    end = Number.parseInt(wildcard.replaceAll('?', 'F'), 16)
  }
  if (start <= end && end <= maxCodePoint) return { start, end }
}

export function buildCssUnicodeRange(
  sample: string,
  rangeList: string,
  ignoreWhitespace = false,
): RangeResult {
  if (sample.length > MAX_SAMPLE_LENGTH) return { error: { field: 'sample', code: 'sampleTooLong' } }
  if (rangeList.length > MAX_RANGE_LIST_LENGTH) return { error: { field: 'ranges', code: 'listTooLong' } }

  const codePoints = new Set<number>()
  for (const character of sample) {
    const point = character.codePointAt(0)!
    if (point >= 0xd800 && point <= 0xdfff) return { error: { field: 'sample', code: 'invalidText' } }
    if (!ignoreWhitespace || !unicodeWhitespace.test(character)) codePoints.add(point)
  }
  const intervals = Array.from(codePoints, point => ({ start: point, end: point }))
  if (rangeList.replace(cssWhitespace, '')) {
    const items = rangeList.split(',')
    for (const [index, item] of items.entries()) {
      const range = parseRange(item.replace(cssWhitespace, ''))
      if (!range) return { error: { field: 'ranges', code: 'invalidRange', item: index + 1 } }
      intervals.push(range)
    }
  }
  if (!intervals.length) return { error: { field: 'sample', code: 'empty' } }

  intervals.sort((left, right) => left.start - right.start)
  const merged: Interval[] = []
  for (const interval of intervals) {
    const previous = merged.at(-1)
    if (previous && interval.start <= previous.end + 1) {
      previous.end = Math.max(previous.end, interval.end)
    } else {
      merged.push(interval)
    }
  }

  let count = 0
  const tokens = merged.map(({ start, end }) => {
    count += end - start + 1
    const first = start.toString(16).toUpperCase()
    return start === end ? `U+${first}` : `U+${first}-${end.toString(16).toUpperCase()}`
  })
  return {
    declaration: `unicode-range: ${tokens.join(', ')};`,
    codePoints: count,
    rangeCount: merged.length,
  }
}
