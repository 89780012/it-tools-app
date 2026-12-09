export const PNG_HEADER_BYTES = 33
export const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10] as const
const bitDepths: Readonly<Record<number, readonly number[]>> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
}

export type PngErrorCode =
  | 'size' | 'signature' | 'truncated' | 'type' | 'header'
  | 'duplicateHeader' | 'missingIdat' | 'splitIdat' | 'badEnd' | 'missingEnd' | 'chunkLimit'

export class PngError extends Error {
  constructor(public code: PngErrorCode, public offset = 0) {
    super(code)
  }
}

export function readIhdr(view: DataView, offset: number, length: number) {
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

export function readPngHeader(bytes: Uint8Array) {
  if (!PNG_SIGNATURE.every((byte, index) => byte === bytes[index])) throw new PngError('signature')
  if (bytes.length < PNG_HEADER_BYTES) throw new PngError('truncated', PNG_SIGNATURE.length)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(12) !== 0x49484452) throw new PngError('header', PNG_SIGNATURE.length) // IHDR
  return readIhdr(view, PNG_SIGNATURE.length, view.getUint32(PNG_SIGNATURE.length))
}
