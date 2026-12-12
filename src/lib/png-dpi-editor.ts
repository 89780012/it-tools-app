import { calculateCrc } from './crc'
import { normalizeDecimalDigits } from './decimal-digits'
import { inspectPng } from './png-chunk-inspector'
import { PNG_HEADER_BYTES } from './png-header'

export const MIN_PNG_DPI = 1
export const MAX_PNG_DPI = 12000
export const METERS_PER_INCH = 0.0254
const PHYS_PAYLOAD_BYTES = 9
const PHYS_CHUNK_BYTES = PHYS_PAYLOAD_BYTES + 12

type PngDensityErrorCode = 'crc' | 'trailing' | 'duplicate' | 'order' | 'density' | 'dpi'

export class PngDensityError extends Error {
  constructor(public code: PngDensityErrorCode, public offset = 0) {
    super(code)
  }
}

export function readPngDensity(bytes: Uint8Array) {
  const { header: { width, height }, chunks, trailingBytes } = inspectPng(bytes)
  const mismatch = chunks.find(chunk => !chunk.crcMatches)
  if (mismatch) throw new PngDensityError('crc', mismatch.offset)
  if (trailingBytes) throw new PngDensityError('trailing', bytes.length - trailingBytes)

  const densityChunk = chunks.find(chunk => chunk.type === 'pHYs')
  let density: { x: number; y: number; unit: 'meter' | 'aspect'; offset: number } | undefined
  if (densityChunk) {
    const { offset, length } = densityChunk
    const duplicate = chunks.find(chunk => chunk.type === 'pHYs' && chunk.offset !== offset)
    if (duplicate) throw new PngDensityError('duplicate', duplicate.offset)
    if (chunks.some(chunk => chunk.type === 'IDAT' && chunk.offset < offset)) {
      throw new PngDensityError('order', offset)
    }
    if (length !== PHYS_PAYLOAD_BYTES) throw new PngDensityError('density', offset)
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 8, length)
    const unit = view.getUint8(8)
    if (unit > 1) throw new PngDensityError('density', offset)
    density = { x: view.getUint32(0), y: view.getUint32(4), unit: unit === 1 ? 'meter' : 'aspect', offset }
  }
  return { bytes, width, height, density }
}

export function writePngDensity(source: ReturnType<typeof readPngDensity>, input: string) {
  const trimmed = input.trim()
  if (trimmed.length > 5) throw new PngDensityError('dpi')
  const digits = normalizeDecimalDigits(trimmed)
  const dpi = Number(digits)
  if (!/^\d+$/.test(digits) || dpi < MIN_PNG_DPI || dpi > MAX_PNG_DPI) {
    throw new PngDensityError('dpi')
  }
  const pixelsPerMeter = Math.round(dpi / METERS_PER_INCH)
  const chunk = new Uint8Array(PHYS_CHUNK_BYTES)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, PHYS_PAYLOAD_BYTES)
  chunk.set([112, 72, 89, 115], 4) // pHYs
  view.setUint32(8, pixelsPerMeter)
  view.setUint32(12, pixelsPerMeter)
  view.setUint8(16, 1)
  const { crc32 } = calculateCrc(chunk.subarray(4, 17))
  view.setUint32(17, Number(crc32.decimal))

  const { bytes, density } = source
  const offset = density?.offset ?? PNG_HEADER_BYTES
  const oldLength = density ? PHYS_CHUNK_BYTES : 0
  const result = new Uint8Array(bytes.length - oldLength + chunk.length)
  result.set(bytes.subarray(0, offset))
  result.set(chunk, offset)
  result.set(bytes.subarray(offset + oldLength), offset + chunk.length)
  return { bytes: result, pixelsPerMeter, dpi }
}
