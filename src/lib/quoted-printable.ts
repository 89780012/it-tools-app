/** MIME body transfer encoding (RFC 2045), not RFC 2047 header encoding. */
export const MAX_QP_INPUT = 100_000
export type QpOptions = {
  operation: 'encode' | 'decode'
  representation: 'text' | 'hex'
}
export type QpErrorCode =
  | 'empty'
  | 'inputLimit'
  | 'invalidHex'
  | 'invalidUnicode'
  | 'invalidEscape'
  | 'invalidCharacter'
  | 'lineTooLong'
  | 'invalidNewline'
  | 'invalidUtf8'
export class QpError extends Error {
  constructor(
    public code: QpErrorCode,
    public line = 1,
  ) {
    super(code)
    this.name = 'QpError'
  }
}

function utf8(text: string): Uint8Array {
  for (const char of text) {
    const point = char.codePointAt(0)!
    if (point >= 0xd800 && point <= 0xdfff) throw new QpError('invalidUnicode')
  }
  return new TextEncoder().encode(text)
}

function encode(bytes: Uint8Array, text: boolean): string {
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i]
    if (text && byte === 13 && bytes[i + 1] === 10) {
      lines.push(line)
      line = ''
      i++
      continue
    }
    // Always escape spaces/tabs, avoiding ambiguous trailing whitespace.
    const token =
      byte >= 33 && byte <= 126 && byte !== 61
        ? String.fromCharCode(byte)
        : `=${byte.toString(16).toUpperCase().padStart(2, '0')}`
    // Reserve column 76 for the soft-break marker; never split an =XX token.
    if (line.length + token.length > 75) {
      lines.push(`${line}=`)
      line = ''
    }
    line += token
  }
  lines.push(line)
  return lines.join('\r\n')
}

function decode(input: string): Uint8Array {
  const bytes: number[] = []
  const lines = input.split(/\r\n|\n/)
  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]
    const fail = (code: QpErrorCode): never => {
      throw new QpError(code, index + 1)
    }
    if (raw.includes('\r')) fail('invalidNewline')
    if (raw.length > 76) fail('lineTooLong')
    // RFC 2045: delete unencoded whitespace at physical line ends.
    const line = raw.replace(/[\t ]+$/, '')
    const soft = line.endsWith('=') && index < lines.length - 1
    const data = soft ? line.slice(0, -1) : line
    for (let i = 0; i < data.length; i++) {
      const char = data[i]
      if (char === '=') {
        const hex = data.slice(i + 1, i + 3)
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) fail('invalidEscape')
        bytes.push(parseInt(hex, 16))
        i += 2
      } else {
        const code = data.charCodeAt(i)
        if (code !== 9 && code !== 32 && (code < 33 || code > 126))
          fail('invalidCharacter')
        bytes.push(code)
      }
    }
    if (!soft && index < lines.length - 1) bytes.push(13, 10)
  }
  return Uint8Array.from(bytes)
}

export function convertQuotedPrintable(
  input: string,
  options: QpOptions,
): { output: string; bytes: number } {
  if (input.length > MAX_QP_INPUT) throw new QpError('inputLimit')
  if (!input.length) throw new QpError('empty')
  if (options.operation === 'encode') {
    let bytes: Uint8Array
    if (options.representation === 'hex') {
      const hex = input.replace(/[\t\n\r ]/g, '')
      if (!hex) throw new QpError('empty')
      if (!/^(?:[a-fA-F0-9]{2})+$/.test(hex)) throw new QpError('invalidHex')
      bytes = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16))
    } else {
      bytes = utf8(input.replace(/\r\n|\r|\n/g, '\r\n'))
    }
    return {
      output: encode(bytes, options.representation === 'text'),
      bytes: bytes.length,
    }
  }
  const bytes = decode(input)
  if (options.representation === 'hex') {
    return {
      output: Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join(''),
      bytes: bytes.length,
    }
  }
  try {
    return {
      output: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        bytes,
      ),
      bytes: bytes.length,
    }
  } catch {
    throw new QpError('invalidUtf8')
  }
}
