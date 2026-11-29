export const emailHeaderLimits = { input: 20000, words: 100, wordLength: 75 } as const
export type EmailHeaderErrorCode = 'required' | 'limit' | 'newline' | 'syntax' | 'wordLength' | 'base64' | 'q' | 'charset' | 'decode'
export class EmailHeaderError extends Error {
  constructor(public code: EmailHeaderErrorCode, public word = 1) {
    super(code)
    this.name = 'EmailHeaderError'
  }
}

export interface DecodedWord {
  source: string
  charset: string
  resolvedCharset: string
  encoding: 'B' | 'Q'
  bytes: number
  text: string
}

/** Decode encoded-word candidates, not the surrounding address/header grammar. */
export function decodeEmailHeader(input: string): { text: string; words: DecodedWord[] } {
  const fail = (code: EmailHeaderErrorCode, word = 1): never => { throw new EmailHeaderError(code, word) }
  if (input.length > emailHeaderLimits.input) fail('limit')
  if (!input.trim()) fail('required')
  // A textarea normalizes CRLF to LF. Accept either only when followed by WSP.
  const unfolded = input.replace(/\r?\n(?=[\t ])/g, '')
  if (/[\r\n\x00-\x08\x0b-\x1f\x7f]/.test(unfolded)) fail('newline')
  for (const char of unfolded) {
    const point = char.codePointAt(0)!
    if (point >= 0xd800 && point <= 0xdfff) fail('syntax')
  }
  const words: DecodedWord[] = [], output: string[] = []
  let cursor = 0
  while (cursor < unfolded.length) {
    const start = unfolded.indexOf('=?', cursor)
    if (start < 0) { output.push(unfolded.slice(cursor)); break }
    const word = words.length + 1
    if (word > emailHeaderLimits.words) fail('limit', word)
    const charsetEnd = unfolded.indexOf('?', start + 2)
    const encodingEnd = charsetEnd < 0 ? -1 : unfolded.indexOf('?', charsetEnd + 1)
    const end = encodingEnd < 0 ? -1 : unfolded.indexOf('?=', encodingEnd + 1)
    if (end < 0) fail('syntax', word)
    const source = unfolded.slice(start, end + 2)
    if (source.length > emailHeaderLimits.wordLength) fail('wordLength', word)
    const match = /^=\?([A-Za-z0-9._:-]+)\?([bBqQ])\?([\x21-\x3e\x40-\x7e]+)\?=$/.exec(source)
    if (!match) fail('syntax', word)
    const [, charset, encodingInput, data] = match!
    const encoding = encodingInput.toUpperCase() as 'B' | 'Q'
    let bytes: Uint8Array
    if (encoding === 'B') {
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) fail('base64', word)
      const binary = atob(data)
      if (btoa(binary) !== data) fail('base64', word)
      bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
    } else {
      const values: number[] = []
      for (let i = 0; i < data.length; i++) {
        if (data[i] === '=') {
          const hex = data.slice(i + 1, i + 3)
          if (!/^[\da-f]{2}$/i.test(hex)) fail('q', word)
          values.push(parseInt(hex, 16)); i += 2
        } else values.push(data[i] === '_' ? 32 : data.charCodeAt(i))
      }
      bytes = Uint8Array.from(values)
    }
    let decoder: TextDecoder
    try { decoder = new TextDecoder(charset, { fatal: true, ignoreBOM: true }) }
    catch { return fail('charset', word) }
    // WHATWG maps ASCII to Windows-1252. Enforce genuine MIME US-ASCII bytes.
    const ascii = /^(?:us-ascii|ascii)$/i.test(charset)
    if (ascii && bytes.some(byte => byte > 127)) fail('decode', word)
    let text: string
    try { text = decoder.decode(bytes) }
    catch { return fail('decode', word) }
    const gap = unfolded.slice(cursor, start)
    // RFC 2047: only linear whitespace between adjacent encoded words vanishes.
    if (!words.length || !/^[\t ]*$/.test(gap)) output.push(gap)
    output.push(text)
    words.push({ source, charset, resolvedCharset: ascii ? 'us-ascii' : decoder.encoding, encoding, bytes: bytes.length, text })
    cursor = end + 2
  }
  return { text: output.join(''), words }
}
