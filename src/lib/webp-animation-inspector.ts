export const WEBP_MAX_BYTES = 16 * 1024 * 1024
export const WEBP_MAX_FRAMES = 500
export const WEBP_MAX_CHUNKS = 2000

// Three 8 × 8 lossless frames encoded with libwebp_anim at 5 fps, with two plays.
export const WEBP_EXAMPLE = 'UklGRroAAABXRUJQVlA4WAoAAAACAAAABwAABwAAQU5JTQYAAAD/////AgBBTk1GKgAAAAAAAAAAAAcAAAcAAMgAAAJWUDhMEQAAAC8HwAEAB9CbSteo/4GI6H8AAEFOTUYqAAAAAAAAAAAABwAABwAAyAAAAFZQOEwRAAAALwfAAQAH0NLeFKr/gYjofwAAQU5NRioAAAAAAAAAAAAHAAAHAADIAAAAVlA4TBEAAAAvB8ABAAdQscpUuv+BiOh/AAA='

type ErrorCode = 'size' | 'signature' | 'riffLength' | 'chunkBounds' | 'chunkLimit'
  | 'padding' | 'canvas' | 'animation' | 'frameLimit' | 'frameBounds' | 'image'

export class WebpError extends Error {
  constructor(readonly code: ErrorCode, readonly offset = 0) {
    super(code)
  }
}

type Chunk = { type: string; offset: number; start: number; end: number }
type Dimensions = { width: number; height: number }
type ImageInfo = Dimensions & { codec: 'VP8' | 'VP8L'; alphaHint: boolean }
type AnimationInfo = { loopCount: number; backgroundRgba: string }
type Frame = ImageInfo & {
  index: number
  x: number
  y: number
  startMs: number
  durationMs: number
  blend: 'alpha' | 'replace'
  disposal: 'keep' | 'background'
}

export type WebpReport = {
  canvas: Dimensions
  byteLength: number
  trailingBytes: number
} & (
  | { kind: 'still'; image: ImageInfo }
  | {
      kind: 'animated'
      animation: AnimationInfo & { durationMs: number }
      frames: Frame[]
    }
)

export function inspectWebp(bytes: Uint8Array): WebpReport {
  if (bytes.byteLength > WEBP_MAX_BYTES) throw new WebpError('size')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const fourCC = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3])
  const uint24 = (at: number) => view.getUint16(at, true) + bytes[at + 2] * 65536
  if (bytes.length < 12 || fourCC(0) !== 'RIFF' || fourCC(8) !== 'WEBP') throw new WebpError('signature')
  const length = view.getUint32(4, true) + 8
  if (length < 12 || length > bytes.length || length % 2 !== 0) throw new WebpError('riffLength')

  let chunkCount = 0
  function* chunks(start: number, end: number): Generator<Chunk> {
    for (let offset = start; offset < end;) {
      if (++chunkCount > WEBP_MAX_CHUNKS) throw new WebpError('chunkLimit', offset)
      if (end - offset < 8) throw new WebpError('chunkBounds', offset)
      const size = view.getUint32(offset + 4, true)
      const data = offset + 8
      const pad = size % 2
      if (data + size + pad > end) throw new WebpError('chunkBounds', offset)
      if (pad && bytes[data + size] !== 0) throw new WebpError('padding', data + size)
      yield { type: fourCC(offset), offset, start: data, end: data + size }
      offset = data + size + pad
    }
  }

  function readImage(chunk: Chunk, hasAlpha: boolean): ImageInfo {
    const { type, start, end, offset } = chunk
    if (type === 'VP8L') {
      if (hasAlpha || end - start < 5 || bytes[start] !== 0x2f || bytes[start + 4] >> 5) throw new WebpError('image', offset)
      const bits = view.getUint32(start + 1, true)
      return { codec: 'VP8L', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alphaHint: Boolean(bits & 0x10000000) }
    }
    if (end - start < 10 || (bytes[start] & 1) || uint24(start + 3) !== 0x2a019d) throw new WebpError('image', offset)
    const width = view.getUint16(start + 6, true) & 0x3fff
    const height = view.getUint16(start + 8, true) & 0x3fff
    if (!width || !height) throw new WebpError('image', offset)
    return { codec: 'VP8', width, height, alphaHint: hasAlpha }
  }

  function readFrame(chunk: Chunk, canvas: Dimensions, index: number, startMs: number): Frame {
    const { offset, start, end } = chunk
    if (end - start < 16) throw new WebpError('frameBounds', offset)
    const x = uint24(start) * 2
    const y = uint24(start + 3) * 2
    const width = uint24(start + 6) + 1
    const height = uint24(start + 9) + 1
    if (x + width > canvas.width || y + height > canvas.height) throw new WebpError('frameBounds', offset)
    const flags = bytes[start + 15]
    let hasAlpha = false
    let image: ImageInfo | undefined
    for (const sub of chunks(start + 16, end)) {
      if (sub.type === 'ALPH') {
        if (hasAlpha || image || sub.end === sub.start) throw new WebpError('image', sub.offset)
        hasAlpha = true
      } else if (sub.type === 'VP8 ' || sub.type === 'VP8L') {
        if (image) throw new WebpError('image', sub.offset)
        image = readImage(sub, hasAlpha)
      }
    }
    if (!image || image.width !== width || image.height !== height) throw new WebpError('image', offset)
    return {
      ...image, index, x, y, startMs, durationMs: uint24(start + 12),
      blend: flags & 2 ? 'replace' : 'alpha', disposal: flags & 1 ? 'background' : 'keep',
    }
  }

  let canvas: Dimensions | undefined
  let animated = false
  let animation: AnimationInfo | undefined
  let hasAlpha = false
  let image: ImageInfo | undefined
  const frames: Frame[] = []
  let durationMs = 0
  for (const chunk of chunks(12, length)) {
    const { type, start, end, offset } = chunk
    switch (type) {
      case 'VP8X': {
        if (offset !== 12 || end - start < 10) throw new WebpError('canvas', offset)
        const width = uint24(start + 4) + 1
        const height = uint24(start + 7) + 1
        if (width * height > 0xffffffff) throw new WebpError('canvas', offset)
        canvas = { width, height }
        animated = Boolean(bytes[start] & 2)
        break
      }
      case 'ANIM':
        if (!animated) break
        if (animation || end - start !== 6) throw new WebpError('animation', offset)
        animation = {
          loopCount: view.getUint16(start + 4, true),
          backgroundRgba: '#' + [2, 1, 0, 3].map(index => bytes[start + index].toString(16).padStart(2, '0')).join(''),
        }
        break
      case 'ANMF': {
        if (!canvas || !animation) throw new WebpError('animation', offset)
        if (frames.length === WEBP_MAX_FRAMES) throw new WebpError('frameLimit', offset)
        const frame = readFrame(chunk, canvas, frames.length + 1, durationMs)
        frames.push(frame)
        durationMs += frame.durationMs
        break
      }
      case 'ALPH':
        if (!canvas || animated || hasAlpha || image || start === end) throw new WebpError('image', offset)
        hasAlpha = true
        break
      case 'VP8 ':
      case 'VP8L':
        if (animated || image) throw new WebpError('image', offset)
        image = readImage(chunk, hasAlpha)
        if (canvas && (image.width !== canvas.width || image.height !== canvas.height)) throw new WebpError('image', offset)
        break
    }
  }
  const file = { byteLength: bytes.length, trailingBytes: bytes.length - length }
  if (animated && canvas && animation && frames.length) {
    return { ...file, kind: 'animated', canvas, animation: { ...animation, durationMs }, frames }
  }
  if (animated) throw new WebpError('animation', length)
  if (!image) throw new WebpError('image', length)
  return { ...file, kind: 'still', canvas: canvas ?? { width: image.width, height: image.height }, image }
}
