import { normalizeDecimalDigits } from './decimal-digits'
import { inspectPng, PngError } from './png-chunk-inspector'
import { readPngHeader } from './png-header'

export const PNG_DIFF_FILE_MIB = 8
export const PNG_DIFF_MAX_SIDE = 2048
// Browsers may split a single compressed image into thousands of small IDAT chunks.
export const PNG_DIFF_MAX_CHUNKS = 4096

export type PngDiffSource = 'reference' | 'candidate'
export type PngDiffField = PngDiffSource | 'tolerance'
type ErrorCode = 'missingReference' | 'missingCandidate' | 'tolerance' | 'fileSize' | 'imageSize' | 'chunkLimit'
  | 'invalidImage' | 'animated' | 'dimensions' | 'render'

export class PngDiffError extends Error {
  constructor(public code: ErrorCode, public field?: PngDiffField) {
    super(code)
  }
}

export function parsePngDiffTolerance(value: string) {
  const digits = normalizeDecimalDigits(value.trim())
  if (!/^\d{1,3}$/.test(digits) || Number(digits) > 255) throw new PngDiffError('tolerance', 'tolerance')
  return Number(digits)
}

export function diffPngPixels(reference: ImageData, candidate: ImageData, tolerance: number) {
  const { width, height, data: before } = reference
  if (width !== candidate.width || height !== candidate.height) {
    throw new PngDiffError('dimensions', 'candidate')
  }
  const after = candidate.data
  const mask = new Uint8ClampedArray(before.length)
  const threshold = tolerance * 255
  let changedPixels = 0
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0, offset = 0; y < height; y++) {
    for (let x = 0; x < width; x++, offset += 4) {
      const beforeAlpha = before[offset + 3]
      const afterAlpha = after[offset + 3]
      // Compare premultiplied colors so hidden RGB in fully transparent pixels is immaterial.
      // Keep the factor of 255 on both sides to compare exactly without rounding.
      if (Math.abs(beforeAlpha - afterAlpha) <= tolerance &&
          Math.abs(before[offset] * beforeAlpha - after[offset] * afterAlpha) <= threshold &&
          Math.abs(before[offset + 1] * beforeAlpha - after[offset + 1] * afterAlpha) <= threshold &&
          Math.abs(before[offset + 2] * beforeAlpha - after[offset + 2] * afterAlpha) <= threshold) continue

      changedPixels++
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
      mask[offset] = 255
      mask[offset + 2] = 128
      mask[offset + 3] = 255
    }
  }

  const totalPixels = width * height
  const bounds = changedPixels > 0
    ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
    : null
  return {
    mask,
    report: { width, height, tolerance, changedPixels, totalPixels, changedRatio: changedPixels / totalPixels, bounds },
  }
}

export async function validateDiffPng(file: File, field: PngDiffSource, signal: AbortSignal) {
  if (file.size > PNG_DIFF_FILE_MIB * 1024 * 1024) throw new PngDiffError('fileSize', field)
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    signal.throwIfAborted()
    const { width, height } = readPngHeader(bytes)
    if (width > PNG_DIFF_MAX_SIDE || height > PNG_DIFF_MAX_SIDE) throw new PngDiffError('imageSize', field)
    const png = inspectPng(bytes, PNG_DIFF_MAX_CHUNKS)
    if (png.crcMismatches || png.trailingBytes) throw new PngDiffError('invalidImage', field)
    if (png.chunks.some(({ type }) => type === 'acTL' || type === 'fcTL' || type === 'fdAT')) {
      throw new PngDiffError('animated', field)
    }
    return { width, height }
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof PngDiffError) throw error
    throw new PngDiffError(error instanceof PngError && error.code === 'chunkLimit' ? 'chunkLimit' : 'invalidImage', field)
  }
}

async function readPixels(file: File, field: PngDiffSource, context: CanvasRenderingContext2D, signal: AbortSignal) {
  const { width, height } = context.canvas
  if (typeof createImageBitmap !== 'function') throw new PngDiffError('render')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'none' })
  } catch {
    throw new PngDiffError('invalidImage', field)
  }
  try {
    signal.throwIfAborted()
    if (bitmap.width !== width || bitmap.height !== height) throw new PngDiffError('invalidImage', field)
    context.clearRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0)
    return context.getImageData(0, 0, width, height)
  } finally {
    bitmap.close()
  }
}

function canvasContext(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new PngDiffError('render')
  return context
}

async function encodePng(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  signal.throwIfAborted()
  if (!blob) throw new PngDiffError('render')
  return blob
}

export async function comparePngFiles(reference: File, candidate: File, tolerance: number, signal: AbortSignal) {
  const { width, height } = await validateDiffPng(reference, 'reference', signal)
  const second = await validateDiffPng(candidate, 'candidate', signal)
  if (width !== second.width || height !== second.height) throw new PngDiffError('dimensions', 'candidate')
  const context = canvasContext(width, height)
  const { canvas } = context
  try {
    const before = await readPixels(reference, 'reference', context, signal)
    const after = await readPixels(candidate, 'candidate', context, signal)
    signal.throwIfAborted()
    const { mask, report } = diffPngPixels(before, after, tolerance)
    context.putImageData(new ImageData(mask, width, height), 0, 0)
    return { report, png: await encodePng(canvas, signal) }
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function createPngDiffExample(signal: AbortSignal) {
  const context = canvasContext(128, 88)
  const { canvas } = context
  try {
    context.fillStyle = '#edf3f9'
    context.fillRect(0, 0, 128, 88)
    context.fillStyle = '#27365a'
    context.fillRect(0, 0, 128, 14)
    context.fillStyle = '#89abc8'
    context.fillRect(10, 26, 22, 44)
    context.fillRect(42, 26, 20, 14)
    context.fillRect(42, 48, 68, 7)
    const reference = await encodePng(canvas, signal)
    context.fillStyle = '#507c9e'
    context.fillRect(42, 26, 20, 14)
    context.fillRect(96, 64, 6, 6)
    const candidate = await encodePng(canvas, signal)
    return {
      reference: new File([reference], 'reference.png', { type: 'image/png' }),
      candidate: new File([candidate], 'candidate.png', { type: 'image/png' }),
    }
  } finally {
    canvas.width = canvas.height = 0
  }
}
