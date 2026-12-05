import { formatSubtitleTimestamp as srtTime, parseSrtCue, readSrtBlocks, SrtError } from './srt'

export { SrtError } from './srt'
export { srtTime }
export type SrtErrorCode = SrtError['code']
const MAX_TIME = 359_999_999
export const SRT_EXAMPLE = '1\n00:00:02,000 --> 00:00:04,500\nHello, world!\n\n2\n00:00:05,250 --> 00:00:07,000\nSecond subtitle.\nTwo lines.\n'
export interface SrtResult { output: string; count: number; offset: number; earliest: number; latest: number }

/** Strict SubRip profile. One pass over bounded text; no DOM or HTML interpretation. */
export function shiftSrt(source: string, offsetInput: string): SrtResult {
  const offsetText = offsetInput.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (offsetInput.length > 200 || !/^[+-]?[0-9]+$/.test(offsetText) || Math.abs(Number(offsetText)) > 86_400_000)
    throw new SrtError('offset', 'offset')
  const offset = Number(offsetText) || 0
  const blocks = readSrtBlocks(source)
  let earliest = MAX_TIME, latest = 0
  const output = blocks.map((block, index) => {
    const cue = index + 1
    const { identifier, start, end, text } = parseSrtCue(block, cue)
    const shiftedStart = start + offset, shiftedEnd = end + offset
    if (shiftedStart < 0 || shiftedEnd > MAX_TIME) throw new SrtError('bounds', 'source', cue)
    earliest = Math.min(earliest, shiftedStart); latest = Math.max(latest, shiftedEnd)
    return `${identifier}\n${srtTime(shiftedStart)} --> ${srtTime(shiftedEnd)}\n${text}`
  }).join('\n\n') + '\n'
  return { output, count: blocks.length, offset, earliest, latest }
}
