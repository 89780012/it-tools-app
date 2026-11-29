export type IdnErrorCode = 'empty' | 'limit' | 'format' | 'idna' | 'ip' | 'label' | 'labelLength' | 'domainLength'
export class IdnError extends Error {
  constructor(public code: IdnErrorCode) { super(code); this.name = 'IdnError' }
}

// RFC 3492 section 6.2. Only called for ASCII labels validated by URL.
// Explicit overflow/scalar checks keep the decoder safe independently as well.
function decodeLabel(label: string): string {
  if (!label.startsWith('xn--')) return label
  const payload = label.slice(4), output: number[] = []
  let n = 128, i = 0, bias = 72, cursor = 0
  const delimiter = payload.lastIndexOf('-')
  if (delimiter >= 0) {
    for (const char of payload.slice(0, delimiter)) output.push(char.charCodeAt(0))
    cursor = delimiter + 1
  }
  while (cursor < payload.length) {
    const old = i
    let weight = 1
    for (let k = 36; ; k += 36) {
      const char = payload.charCodeAt(cursor++)
      const digit = char >= 97 && char <= 122 ? char - 97 : char >= 48 && char <= 57 ? char - 22 : -1
      if (digit < 0 || !Number.isSafeInteger(i + digit * weight)) throw new IdnError('idna')
      i += digit * weight
      const threshold = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias
      if (digit < threshold) break
      weight *= 36 - threshold
      if (!Number.isSafeInteger(weight)) throw new IdnError('idna')
    }
    const count = output.length + 1
    let delta = old === 0 ? Math.floor((i - old) / 700) : Math.floor((i - old) / 2)
    delta += Math.floor(delta / count)
    let k = 0
    while (delta > 455) { delta = Math.floor(delta / 35); k += 36 }
    bias = k + Math.floor(36 * delta / (delta + 38))
    n += Math.floor(i / count)
    i %= count
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) throw new IdnError('idna')
    output.splice(i++, 0, n)
  }
  return String.fromCodePoint(...output)
}

export function convertIdn(input: string) {
  if (input.length > 4096) throw new IdnError('limit')
  const source = input.trim()
  if (!source) throw new IdnError('empty')
  // Forbid URL escapes, credentials, ports, paths and silent tab/newline removal.
  if (/[\s\u0000-\u0020\u007f/\\:@?#%\[\]]/u.test(source) || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(source)) throw new IdnError('format')
  let ascii: string
  try { ascii = new URL(`http://${source}/`).hostname }
  catch { throw new IdnError('idna') }
  if (/^\d+\.\d+\.\d+\.\d+\.?$/.test(ascii)) throw new IdnError('ip')
  const trailingDot = ascii.endsWith('.'), name = trailingDot ? ascii.slice(0, -1) : ascii
  const labels = name.split('.')
  if (labels.some(label => !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) throw new IdnError('label')
  if (labels.some(label => label.length > 63)) throw new IdnError('labelLength')
  if (name.length > 253) throw new IdnError('domainLength')
  const decoded = labels.map(label => ({ ascii: label, unicode: decodeLabel(label), bytes: label.length }))
  const unicode = decoded.map(label => label.unicode).join('.') + (trailingDot ? '.' : '')
  try { if (new URL(`http://${unicode}/`).hostname !== ascii) throw new Error() }
  catch { throw new IdnError('idna') }
  return { ascii, unicode, labels: decoded, bytes: name.length, trailingDot }
}
