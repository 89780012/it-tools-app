export type SrtErrorCode = 'empty' | 'length' | 'characters' | 'count' | 'format' | 'order' | 'bounds' | 'offset'
export class SrtError extends Error {
  constructor(public code: SrtErrorCode, public field: 'source' | 'offset' = 'source', public cue = 0) { super(code) }
}
const MAX_TIME = 359_999_999
export const SRT_EXAMPLE = '1\n00:00:02,000 --> 00:00:04,500\nHello, world!\n\n2\n00:00:05,250 --> 00:00:07,000\nSecond subtitle.\nTwo lines.\n'
export function srtTime(ms: number): string {
  return `${String(Math.floor(ms / 3_600_000)).padStart(2, '0')}:${String(Math.floor(ms / 60_000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`
}
export interface SrtResult { output: string; count: number; offset: number; earliest: number; latest: number }

/** Strict SubRip profile. One pass over bounded text; no DOM or HTML interpretation. */
export function shiftSrt(source: string, offsetInput: string): SrtResult {
  const offsetText = offsetInput.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (offsetInput.length > 200 || !/^[+-]?[0-9]+$/.test(offsetText) || Math.abs(Number(offsetText)) > 86_400_000)
    throw new SrtError('offset', 'offset')
  const offset = Number(offsetText) || 0
  if (source.length > 200_000) throw new SrtError('length')
  const physicalLines = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n')
  let first = 0, last = physicalLines.length - 1
  while (first <= last && /^[ \t]*$/.test(physicalLines[first])) first++
  while (last >= first && /^[ \t]*$/.test(physicalLines[last])) last--
  if (first > last) throw new SrtError('empty')
  const text = physicalLines.slice(first, last + 1).join('\n')
  if (/[\u0000-\u0008\u000b-\u001f\u007f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text))
    throw new SrtError('characters')
  const blocks = text.split(/\n[ \t]*\n(?:[ \t]*\n)*/)
  if (blocks.length > 1000) throw new SrtError('count')
  let earliest = MAX_TIME, latest = 0
  const output = blocks.map((block, index) => {
    const lines = block.split('\n'), cue = index + 1
    const timing = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})[ \t]+-->[ \t]+(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(lines[1] ?? '')
    if (!/^[0-9]{1,9}$/.test(lines[0]) || Number(lines[0]) === 0 || !timing || lines.length < 3 || !lines.slice(2).some(line => /[^ \t]/.test(line)))
      throw new SrtError('format', 'source', cue)
    const timestamp = (i: number) => Number(timing[i]) * 3_600_000 + Number(timing[i + 1]) * 60_000 + Number(timing[i + 2]) * 1000 + Number(timing[i + 3])
    const start = timestamp(1), end = timestamp(5)
    if (end < start) throw new SrtError('order', 'source', cue)
    const shiftedStart = start + offset, shiftedEnd = end + offset
    if (shiftedStart < 0 || shiftedEnd > MAX_TIME) throw new SrtError('bounds', 'source', cue)
    earliest = Math.min(earliest, shiftedStart); latest = Math.max(latest, shiftedEnd)
    return `${lines[0]}\n${srtTime(shiftedStart)} --> ${srtTime(shiftedEnd)}\n${lines.slice(2).join('\n')}`
  }).join('\n\n') + '\n'
  return { output, count: blocks.length, offset, earliest, latest }
}
