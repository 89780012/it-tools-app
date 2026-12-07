import { calculateCrc, CRC_MAX_BYTES, formatCrc } from './crc'

export const PNG_MAX_BYTES = CRC_MAX_BYTES
export const PNG_MAX_CHUNKS = 1000
const signature = [137, 80, 78, 71, 13, 10, 26, 10]
const bitDepths: Readonly<Record<number, readonly number[]>> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
}

// A 2×1 RGBA PNG with a tEXt chunk and a single IDAT chunk.
const exampleHex = '89504e470d0a1a0a0000000d4948445200000002000000010806000000f4227f8a0000001274455874436f6d6d656e7400546f6f6c6b6974507562f6a35c350000001149444154789c63509f74feffff5dceff0116c3058399b446e50000000049454e44ae426082'
export const PNG_EXAMPLE = Uint8Array.from(exampleHex.match(/../g)!, hex => Number.parseInt(hex, 16))

export type PngErrorCode =
  | 'size' | 'signature' | 'truncated' | 'type' | 'header'
  | 'duplicateHeader' | 'missingIdat' | 'splitIdat' | 'badEnd' | 'missingEnd' | 'chunkLimit'

export class PngError extends Error {
  constructor(public code: PngErrorCode, public offset = 0) {
    super(code)
  }
}

function readHeader(view: DataView, offset: number, length: number) {
  if (length !== 13) throw new PngError('header', offset)
  const data = offset + 8
  const width = view.getUint32(data)
  const height = view.getUint32(data + 4)
  const bitDepth = view.getUint8(data + 8)
  const colorType = view.getUint8(data + 9)
  const compression = view.getUint8(data + 10)
  const filter = view.getUint8(data + 11)
  const interlace = view.getUint8(data + 12)
  if (!width || !height || width > 0x7fffffff || height > 0x7fffffff ||
      !bitDepths[colorType]?.includes(bitDepth) || compression !== 0 || filter !== 0 || interlace > 1) {
    throw new PngError('header', offset)
  }
  return { width, height, bitDepth, colorType, interlace: interlace === 1 ? 'Adam7' : 'none' }
}

interface PngChunk {
  type: string
  offset: number
  length: number
  storedCrc: string
  computedCrc: string
  crcMatches: boolean
}

export function inspectPng(bytes: Uint8Array) {
  if (bytes.length > PNG_MAX_BYTES) throw new PngError('size')
  if (!signature.every((byte, index) => byte === bytes[index])) throw new PngError('signature')

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: PngChunk[] = []
  let header: ReturnType<typeof readHeader> | undefined
  let sawIdat = false
  let crcMismatches = 0
  let offset = signature.length
  while (offset < bytes.length) {
    if (chunks.length === PNG_MAX_CHUNKS) throw new PngError('chunkLimit', offset)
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
      header = readHeader(view, offset, length)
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
