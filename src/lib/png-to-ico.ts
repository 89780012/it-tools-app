import { PNG_HEADER_BYTES, PNG_SIGNATURE, readPngHeader } from './png-header'

export const icoSizes = [16, 32, 48, 64, 128, 256] as const
export type IcoSize = (typeof icoSizes)[number]
export const icoLimits = { fileMiB: 8, sourceSide: 2048 }

export type IcoErrorCode = 'missing' | 'fileSize' | 'png' | 'dimensions' | 'sizes' | 'decode' | 'render'

export class IcoError extends Error {
  constructor(public code: IcoErrorCode) {
    super(code)
  }
}

function selectSizes(requested: readonly number[]) {
  const sizes = icoSizes.filter(size => requested.includes(size))
  if (!sizes.length || sizes.length !== requested.length) throw new IcoError('sizes')
  return sizes
}

export async function readIcoSource(file: Blob) {
  if (file.size > icoLimits.fileMiB * 1024 ** 2) throw new IcoError('fileSize')
  let header: ReturnType<typeof readPngHeader>
  try {
    header = readPngHeader(new Uint8Array(await file.slice(0, PNG_HEADER_BYTES).arrayBuffer()))
  } catch {
    throw new IcoError('png')
  }
  const { width, height } = header
  if (Math.max(width, height) > icoLimits.sourceSide) throw new IcoError('dimensions')
  return { width, height }
}

async function pngDefaultImage(file: Blob) {
  const view = new DataView(await file.arrayBuffer())
  let offset: number = PNG_SIGNATURE.length
  while (offset + 12 <= view.byteLength) {
    const length = view.getUint32(offset)
    const type = view.getUint32(offset + 4)
    const next = offset + length + 12
    if (next > view.byteLength || type === 0x49444154) break // IDAT
    if (length === 8 && type === 0x6163544c) { // acTL must precede IDAT
      // Without animation control, the PNG decoder uses the default image in IDAT.
      return new Blob([file.slice(0, offset), file.slice(next)], { type: 'image/png' })
    }
    offset = next
  }
  return file
}

export function fitIcon(width: number, height: number, size: IcoSize) {
  const scale = size / Math.max(width, height)
  const fittedWidth = Math.max(1, Math.round(width * scale))
  const fittedHeight = Math.max(1, Math.round(height * scale))
  return {
    x: Math.floor((size - fittedWidth) / 2),
    y: Math.floor((size - fittedHeight) / 2),
    width: fittedWidth,
    height: fittedHeight,
  }
}

type IconFrame = { size: IcoSize; png: Blob }

export function packPngFrames(frames: readonly IconFrame[]) {
  selectSizes(frames.map(frame => frame.size))
  const directory = new Uint8Array(6 + 16 * frames.length)
  const view = new DataView(directory.buffer)
  view.setUint16(2, 1, true) // ICO, as opposed to CUR
  view.setUint16(4, frames.length, true)
  let offset = directory.byteLength
  for (const [index, frame] of frames.entries()) {
    const entry = 6 + 16 * index
    const side = frame.size === 256 ? 0 : frame.size
    view.setUint8(entry, side)
    view.setUint8(entry + 1, side)
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, frame.png.size, true)
    view.setUint32(entry + 12, offset, true)
    offset += frame.png.size
  }
  return new Blob([directory, ...frames.map(frame => frame.png)], { type: 'image/vnd.microsoft.icon' })
}

export async function convertPngToIco(file: Blob | null, requested: readonly number[], signal: AbortSignal) {
  if (!file) throw new IcoError('missing')
  const sizes = selectSizes(requested)
  signal.throwIfAborted()
  const source = await readIcoSource(file)
  signal.throwIfAborted()
  const still = await pngDefaultImage(file)
  signal.throwIfAborted()

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(still, { imageOrientation: 'none' })
  } catch {
    throw new IcoError('decode')
  }
  const canvas = document.createElement('canvas')
  const frames: IconFrame[] = []
  try {
    signal.throwIfAborted()
    if (bitmap.width !== source.width || bitmap.height !== source.height) throw new IcoError('decode')
    const context = canvas.getContext('2d')
    if (!context) throw new IcoError('render')
    for (const size of sizes) {
      canvas.width = canvas.height = size
      context.imageSmoothingQuality = 'high'
      const { x, y, width, height } = fitIcon(source.width, source.height, size)
      context.drawImage(bitmap, x, y, width, height)
      const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      signal.throwIfAborted()
      if (!png) throw new IcoError('render')
      frames.push({ size, png })
    }
    return { source, frames, ico: packPngFrames(frames) }
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}
