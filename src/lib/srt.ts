export const SRT_MAX_LENGTH = 200_000
export const SRT_MAX_CUES = 1_000

export type SrtSourceError = 'empty' | 'length' | 'characters' | 'count' | 'format' | 'order'

export class SrtError extends Error {
  constructor(
    public code: SrtSourceError | 'bounds' | 'offset',
    public field: 'source' | 'offset' = 'source',
    public cue = 0,
  ) {
    super(code)
  }
}

export function readSrtBlocks(source: string): string[] {
  if (source.length > SRT_MAX_LENGTH) throw new SrtError('length')
  const physicalLines = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n')
  let first = 0
  let last = physicalLines.length - 1
  while (first <= last && /^[ \t]*$/.test(physicalLines[first])) first++
  while (last >= first && /^[ \t]*$/.test(physicalLines[last])) last--
  if (first > last) throw new SrtError('empty')
  const text = physicalLines.slice(first, last + 1).join('\n')
  if (/[\u0000-\u0008\u000b-\u001f\u007f\uD800-\uDFFF]/u.test(text))
    throw new SrtError('characters')
  const blocks = text.split(/\n[ \t]*\n(?:[ \t]*\n)*/)
  if (blocks.length > SRT_MAX_CUES) throw new SrtError('count')
  return blocks
}

export function parseSrtCue(block: string, cue: number) {
  const [identifier, timeLine, ...text] = block.split('\n')
  const timing = /^(\d{2}):([0-5]\d):([0-5]\d),(\d{3})[ \t]+-->[ \t]+(\d{2}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(timeLine ?? '')
  if (!/^[0-9]{1,9}$/.test(identifier) || Number(identifier) === 0 || !timing || !text.some(line => /[^ \t]/.test(line)))
    throw new SrtError('format', 'source', cue)
  const timestamp = (index: number) =>
    Number(timing[index]) * 3_600_000 + Number(timing[index + 1]) * 60_000
      + Number(timing[index + 2]) * 1_000 + Number(timing[index + 3])
  const start = timestamp(1)
  const end = timestamp(5)
  if (end < start) throw new SrtError('order', 'source', cue)
  return { identifier, start, end, text: text.join('\n') }
}

export function formatSubtitleTimestamp(ms: number, separator: ',' | '.' = ','): string {
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, '0')
  const minutes = String(Math.floor(ms / 60_000) % 60).padStart(2, '0')
  const seconds = String(Math.floor(ms / 1_000) % 60).padStart(2, '0')
  const milliseconds = String(ms % 1_000).padStart(3, '0')
  return `${hours}:${minutes}:${seconds}${separator}${milliseconds}`
}
