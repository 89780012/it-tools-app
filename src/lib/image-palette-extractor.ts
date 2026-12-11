export const paletteLimits = {
  fileMiB: 8,
  imageSide: 4096,
  sampleSide: 256,
  minColors: 2,
  maxColors: 12,
}

export type PaletteErrorCode = 'missing' | 'fileSize' | 'format' | 'decode' | 'dimensions' | 'transparent' | 'render'

export class PaletteError extends Error {
  constructor(readonly code: PaletteErrorCode) {
    super(code)
  }
}

type RGB = [number, number, number]
type ColorBin = { channels: RGB; sums: RGB; count: number }
type ColorBox = { bins: ColorBin[]; channel: 0 | 1 | 2; count: number; score: number }
export type PaletteColor = { hex: string; share: number }
const channels = [0, 1, 2] as const

export function imageMimeType(bytes: Uint8Array) {
  const matches = (offset: number, signature: number[]) => signature.every((byte, index) => bytes[offset + index] === byte)
  if (matches(0, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png'
  if (matches(0, [255, 216, 255])) return 'image/jpeg'
  if (matches(0, [82, 73, 70, 70]) && matches(8, [87, 69, 66, 80])) return 'image/webp'
  return undefined
}

export function paletteSampleDimensions(width: number, height: number) {
  if (width < 1 || height < 1 || width > paletteLimits.imageSide || height > paletteLimits.imageSide) {
    throw new PaletteError('dimensions')
  }
  const scale = Math.min(1, paletteLimits.sampleSide / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function colorBox(bins: ColorBin[]): ColorBox {
  const minima: RGB = [31, 31, 31]
  const maxima: RGB = [0, 0, 0]
  let count = 0
  for (const bin of bins) {
    count += bin.count
    for (const channel of channels) {
      minima[channel] = Math.min(minima[channel], bin.channels[channel])
      maxima[channel] = Math.max(maxima[channel], bin.channels[channel])
    }
  }
  const spans = channels.map(channel => maxima[channel] - minima[channel])
  const channel = spans[0] >= spans[1] && spans[0] >= spans[2] ? 0 : spans[1] >= spans[2] ? 1 : 2
  return { bins, channel, count, score: spans[channel] * count }
}

function splitBox({ bins, channel, count }: ColorBox) {
  bins.sort((left, right) => left.channels[channel] - right.channels[channel])
  let cumulative = 0
  let bestDistance = Infinity
  let split = 0
  for (let index = 1; index < bins.length; index++) {
    cumulative += bins[index - 1].count
    if (bins[index - 1].channels[channel] === bins[index].channels[channel]) continue
    const distance = Math.abs(count / 2 - cumulative)
    if (distance < bestDistance) {
      split = index
      bestDistance = distance
    }
  }
  return [colorBox(bins.slice(0, split)), colorBox(bins.slice(split))]
}

export function extractPalette(pixels: Uint8ClampedArray, maxColors: number): PaletteColor[] {
  const histogram = new Map<number, ColorBin>()
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue
    const red = pixels[index]
    const green = pixels[index + 1]
    const blue = pixels[index + 2]
    const key = (red >> 3) * 1024 + (green >> 3) * 32 + (blue >> 3)
    const bin = histogram.get(key)
    if (bin) {
      bin.count++
      bin.sums[0] += red
      bin.sums[1] += green
      bin.sums[2] += blue
    } else {
      histogram.set(key, { channels: [red >> 3, green >> 3, blue >> 3], sums: [red, green, blue], count: 1 })
    }
  }
  if (!histogram.size) throw new PaletteError('transparent')

  // Split nearby colors by the weighted median along the widest RGB channel.
  const first = colorBox([...histogram.values()])
  const boxes = [first]
  while (boxes.length < maxColors) {
    const largest = boxes.reduce((best, box) => box.score > best.score ? box : best)
    if (!largest.score) break
    boxes.splice(boxes.indexOf(largest), 1, ...splitBox(largest))
  }
  return boxes.map(({ bins, count }) => ({
    hex: '#' + channels.map(channel => {
      const total = bins.reduce((sum, bin) => sum + bin.sums[channel], 0)
      return Math.round(total / count).toString(16).padStart(2, '0').toUpperCase()
    }).join(''),
    share: count / first.count,
  })).sort((left, right) => right.share - left.share || left.hex.localeCompare(right.hex))
}

export function paletteCss(colors: PaletteColor[]) {
  const declarations = colors.map(({ hex }, index) => `  --image-color-${index + 1}: ${hex};`)
  return [':root {', ...declarations, '}', ''].join('\n')
}

export async function samplePaletteImage(file: File, signal: AbortSignal) {
  if (file.size > paletteLimits.fileMiB * 1024 ** 2) throw new PaletteError('fileSize')
  const mimeType = imageMimeType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
  if (!mimeType) throw new PaletteError('format')
  signal.throwIfAborted()

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file.slice(0, file.size, mimeType))
  } catch {
    throw new PaletteError('decode')
  }
  try {
    signal.throwIfAborted()
    const { width, height } = paletteSampleDimensions(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new PaletteError('render')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    return canvas
  } finally {
    bitmap.close()
  }
}
