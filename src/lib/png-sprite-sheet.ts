import { normalizeDecimalDigits } from './decimal-digits'
import { PNG_HEADER_BYTES, readPngHeader } from './png-header'

const mib = 1024 * 1024
export const spriteLimits = {
  files: 32,
  fileMiB: 8,
  totalMiB: 32,
  sourceSide: 2048,
  sheetSide: 4096,
  columns: 32,
  gap: 128,
}

type SpriteErrorCode =
  | 'empty' | 'count' | 'fileSize' | 'totalSize' | 'png' | 'sourceSize'
  | 'columns' | 'gap' | 'sheetSize' | 'decode' | 'render'

export class SpriteError extends Error {
  constructor(public code: SpriteErrorCode, public filename?: string) {
    super(code)
  }
}

type Source = { name: string; width: number; height: number }

function readSetting(input: string, field: 'columns' | 'gap') {
  const digits = normalizeDecimalDigits(input.trim())
  const value = Number(digits)
  const min = field === 'columns' ? 1 : 0
  if (!/^[0-9]{1,3}$/.test(digits) || value < min || value > spriteLimits[field]) {
    throw new SpriteError(field)
  }
  return value
}

function layoutSprites(sources: Source[], requestedColumns: number, gap: number) {
  const columns = Math.min(requestedColumns, sources.length)
  const rows = Math.ceil(sources.length / columns)
  const cellWidth = Math.max(...sources.map(source => source.width))
  const cellHeight = Math.max(...sources.map(source => source.height))
  const width = columns * cellWidth + (columns - 1) * gap
  const height = rows * cellHeight + (rows - 1) * gap
  if (width > spriteLimits.sheetSide || height > spriteLimits.sheetSide) {
    throw new SpriteError('sheetSize')
  }
  const sprites = sources.map(({ name, width, height }, index) => ({
    name,
    x: (index % columns) * (cellWidth + gap),
    y: Math.floor(index / columns) * (cellHeight + gap),
    width,
    height,
  }))
  return { image: 'sprite-sheet.png', width, height, columns, rows, cellWidth, cellHeight, gap, sprites }
}

export async function planSpriteSheet(files: File[], columnsInput: string, gapInput: string, signal: AbortSignal) {
  if (!files.length) throw new SpriteError('empty')
  if (files.length > spriteLimits.files) throw new SpriteError('count')
  const columns = readSetting(columnsInput, 'columns')
  const gap = readSetting(gapInput, 'gap')
  let totalSize = 0
  for (const file of files) {
    if (file.size > spriteLimits.fileMiB * mib) throw new SpriteError('fileSize', file.name)
    totalSize += file.size
  }
  if (totalSize > spriteLimits.totalMiB * mib) throw new SpriteError('totalSize')

  const sources: Source[] = []
  for (const file of files) {
    signal.throwIfAborted()
    let header: ReturnType<typeof readPngHeader>
    try {
      const bytes = new Uint8Array(await file.slice(0, PNG_HEADER_BYTES).arrayBuffer())
      header = readPngHeader(bytes)
    } catch {
      throw new SpriteError('png', file.name)
    }
    const { width, height } = header
    if (width > spriteLimits.sourceSide || height > spriteLimits.sourceSide) {
      throw new SpriteError('sourceSize', file.name)
    }
    sources.push({ name: file.name, width, height })
  }
  signal.throwIfAborted()
  return layoutSprites(sources, columns, gap)
}

export async function buildSpriteSheet(files: File[], columns: string, gap: string, signal: AbortSignal) {
  const manifest = await planSpriteSheet(files, columns, gap, signal)
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = manifest.width
  canvas.height = manifest.height
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new SpriteError('render')
    for (const [index, file] of files.entries()) {
      signal.throwIfAborted()
      const { x, y, width, height } = manifest.sprites[index]
      let bitmap: ImageBitmap
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'none' })
      } catch {
        throw new SpriteError('decode', file.name)
      }
      try {
        signal.throwIfAborted()
        if (bitmap.width !== width || bitmap.height !== height) throw new SpriteError('decode', file.name)
        context.drawImage(bitmap, x, y)
      } finally {
        bitmap.close()
      }
    }
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    signal.throwIfAborted()
    if (!png) throw new SpriteError('render')
    return { manifest, png }
  } finally {
    canvas.width = canvas.height = 0
  }
}
