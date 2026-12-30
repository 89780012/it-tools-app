export const lineEndingBytes = 1024 * 1024
export const lineEndings = { LF: '\n', CRLF: '\r\n', CR: '\r' } as const
export type LineEnding = keyof typeof lineEndings
export type FinalEnding = 'keep' | 'add' | 'remove'
export type LineEndingError = 'empty' | 'tooLarge' | 'invalidText' | 'read'

export const mixedLineEndingExample = 'server=example.test\r\nport=443\nmode=local\rworkers=2'

type Conversion = {
  ok: true
  text: string
  counts: Record<LineEnding, number>
  outputEndings: number
  outputBytes: number
  bom: boolean
  finalEnding: boolean
} | { ok: false; error: LineEndingError }

export function convertLineEndings(input: string | Uint8Array, target: LineEnding, final: FinalEnding): Conversion {
  if (!input.length) return { ok: false, error: 'empty' }
  if (input.length > lineEndingBytes) return { ok: false, error: 'tooLarge' }
  const inputBytes = typeof input === 'string' ? new TextEncoder().encode(input).length : input.length
  if (inputBytes > lineEndingBytes) return { ok: false, error: 'tooLarge' }

  let source: string
  if (typeof input === 'string') {
    source = input
  } else {
    try {
      // Decode the BOM as an ordinary character so it can be included in the output.
      source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input)
    } catch {
      return { ok: false, error: 'invalidText' }
    }
  }
  if (/[\u0000\uD800-\uDFFF]/u.test(source)) return { ok: false, error: 'invalidText' }

  const ending = lineEndings[target]
  const counts = { LF: 0, CRLF: 0, CR: 0 }
  let text = source.replace(/\r\n|\r|\n/g, marker => {
    counts[marker === '\r\n' ? 'CRLF' : marker === '\r' ? 'CR' : 'LF']++
    return ending
  })
  let outputEndings = counts.LF + counts.CRLF + counts.CR
  if (final === 'remove') {
    let end = text.length
    while (end > 0 && (text[end - 1] === '\r' || text[end - 1] === '\n')) end--
    outputEndings -= (text.length - end) / ending.length
    text = text.slice(0, end)
  } else if (final === 'add' && !text.endsWith(ending)) {
    text += ending
    outputEndings++
  }

  return {
    ok: true,
    text,
    counts,
    outputEndings,
    outputBytes: inputBytes - (counts.LF + counts.CR + 2 * counts.CRLF) + outputEndings * ending.length,
    bom: source.startsWith('\uFEFF'),
    finalEnding: text.endsWith(ending),
  }
}
