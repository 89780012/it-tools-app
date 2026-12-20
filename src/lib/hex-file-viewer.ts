export const HEX_BLOCK_BYTES = 128
const BYTES_PER_ROW = 8

export function parseHexOffset(input: string) {
  const text = input.trim()
  if (!/^(?:[0-9]+|0x[0-9a-f]+)$/i.test(text)) return null
  const offset = Number(text)
  return Number.isSafeInteger(offset) ? offset : null
}

export async function readHexBlock(file: Blob, offset: number) {
  if (!Number.isSafeInteger(file.size) || !Number.isSafeInteger(offset) || offset < 0 || offset >= file.size) {
    throw new RangeError('Invalid byte offset or file size')
  }

  const end = offset + Math.min(HEX_BLOCK_BYTES, file.size - offset)
  const bytes = new Uint8Array(await file.slice(offset, end).arrayBuffer())
  if (bytes.length !== end - offset) throw new Error('Incomplete file read')

  const addressWidth = Math.max(8, (file.size - 1).toString(16).length)
  const rows: string[] = []
  for (let i = 0; i < bytes.length; i += BYTES_PER_ROW) {
    const address = (offset + i).toString(16).padStart(addressWidth, '0')
    const row = Array.from(bytes.subarray(i, i + BYTES_PER_ROW))
    const hex = row.map(byte => byte.toString(16).padStart(2, '0')).join(' ')
    const ascii = row.map(byte => byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : '.').join('')
    rows.push(`${address}  ${hex.padEnd(BYTES_PER_ROW * 3 - 1)}  |${ascii}|`)
  }

  return { offset, end, dump: rows.join('\n') + '\n' }
}
