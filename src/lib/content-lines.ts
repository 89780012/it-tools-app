const CRLF = '\r\n'

export function escapeContentText(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;')
}

export function serializeContentLines(lines: string[]): string {
  const encoder = new TextEncoder()
  return lines.map(line => {
    let folded = ''
    let lineBytes = 0
    for (const character of line) {
      const bytes = encoder.encode(character).length
      if (lineBytes + bytes > 75) {
        folded += CRLF + ' '
        lineBytes = 1
      }
      folded += character
      lineBytes += bytes
    }
    return folded
  }).join(CRLF) + CRLF
}
