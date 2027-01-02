import { calculateCrc, CRC_MAX_BYTES, formatCrc } from './crc'
import { PNG_SIGNATURE, PngError, readIhdr } from './png-header'

export { PngError, type PngErrorCode } from './png-header'

export const PNG_MAX_BYTES = CRC_MAX_BYTES
export const PNG_MAX_CHUNKS = 1000

// A 2×1 RGBA PNG with a tEXt chunk and a single IDAT chunk.
const exampleHex = '89504e470d0a1a0a0000000d4948445200000002000000010806000000f4227f8a0000001274455874436f6d6d656e7400546f6f6c6b6974507562f6a35c350000001149444154789c63509f74feffff5dceff0116c3058399b446e50000000049454e44ae426082'
export const PNG_EXAMPLE = Uint8Array.from(exampleHex.match(/../g)!, hex => Number.parseInt(hex, 16))

interface PngChunk {
  type: string
  offset: number
  length: number
  storedCrc: string
  computedCrc: string
  crcMatches: boolean
}

export function inspectPng(bytes: Uint8Array, chunkLimit = PNG_MAX_CHUNKS) {
  if (bytes.length > PNG_MAX_BYTES) throw new PngError('size')
  if (!PNG_SIGNATURE.every((byte, index) => byte === bytes[index])) throw new PngError('signature')

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: PngChunk[] = []
  let header: ReturnType<typeof readIhdr> | undefined
  let sawIdat = false
  let crcMismatches = 0
  let offset: number = PNG_SIGNATURE.length
  while (offset < bytes.length) {
    if (chunks.length === chunkLimit) throw new PngError('chunkLimit', offset)
    // Each chunk has a length, a type, its payload, and a final CRC.
    if (bytes.length - offset < 12) throw new PngError('truncated', offset)
    const length = view.getUint32(offset)
    const crcOffset = offset + 8 + length
    const end = crcOffset + 4
    if (end > bytes.length) throw new PngError('truncated', offset)
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (!/^[A-Za-z]{4}$/.test(type)) throw new PngError('type', offset)

    if (!header) {
      if (type !== 'IHDR') throw new PngError('header', offset)
      header = readIhdr(view, offset, length)
    } else if (type === 'IHDR') {
      throw new PngError('duplicateHeader', offset)
    }
    if (type === 'IDAT') {
      if (sawIdat && chunks.at(-1)?.type !== 'IDAT') throw new PngError('splitIdat', offset)
      sawIdat = true
    }
    if (type === 'IEND') {
      if (length !== 0) throw new PngError('badEnd', offset)
      if (!sawIdat) throw new PngError('missingIdat', offset)
    }

    // PNG computes CRC-32 over the type and payload, excluding the length.
    const storedCrc = formatCrc(view.getUint32(crcOffset)).hex
    const computedCrc = calculateCrc(bytes.subarray(offset + 4, crcOffset)).crc32.hex
    const crcMatches = storedCrc === computedCrc
    if (!crcMatches) crcMismatches++
    chunks.push({ type, offset, length, storedCrc, computedCrc, crcMatches })
    if (type === 'IEND') {
      return { byteLength: bytes.length, header, chunks, crcMismatches, trailingBytes: bytes.length - end }
    }
    offset = end
  }
  throw new PngError(header ? 'missingEnd' : 'header', offset)
}
