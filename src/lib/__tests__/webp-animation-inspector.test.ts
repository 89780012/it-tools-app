import { describe, expect, it } from 'vitest'
import { inspectWebp, WEBP_EXAMPLE, WEBP_MAX_BYTES, WEBP_MAX_CHUNKS, WEBP_MAX_FRAMES } from '../webp-animation-inspector'

function chunk(type: string, body: Uint8Array) {
  const bytes = Buffer.alloc(8 + body.length + body.length % 2)
  bytes.write(type, 0, 'ascii')
  bytes.writeUInt32LE(body.length, 4)
  bytes.set(body, 8)
  return bytes
}

function webp(...chunks: Buffer[]) {
  const header = Buffer.from('RIFF\0\0\0\0WEBP', 'ascii')
  header.writeUInt32LE(4 + chunks.reduce((length, entry) => length + entry.length, 0), 4)
  return Buffer.concat([header, ...chunks])
}

function canvas(width: number, height: number, flags = 2) {
  const body = Buffer.alloc(10)
  body[0] = flags
  body.writeUIntLE(width - 1, 4, 3)
  body.writeUIntLE(height - 1, 7, 3)
  return chunk('VP8X', body)
}

const animation = chunk('ANIM', Buffer.of(0x33, 0x22, 0x11, 0x44, 0, 0))
const lossless = chunk('VP8L', Buffer.of(0x2f, 0x01, 0x40, 0, 0x10))
const lossy = chunk('VP8 ', Buffer.of(0x10, 0, 0, 0x9d, 0x01, 0x2a, 2, 0, 2, 0))
const unknown = chunk('TEST', Buffer.of(0x42))

function frame(x: number, y: number, durationMs: number, flags: number, ...parts: Buffer[]) {
  const body = Buffer.alloc(16)
  body.writeUIntLE(x / 2, 0, 3)
  body.writeUIntLE(y / 2, 3, 3)
  body[6] = body[9] = 1
  body.writeUIntLE(durationMs, 12, 3)
  body[15] = flags
  return chunk('ANMF', Buffer.concat([body, ...parts]))
}

describe('inspectWebp', () => {
  it('reads the actual encoded example with a finite loop count', () => {
    const report = inspectWebp(Buffer.from(WEBP_EXAMPLE, 'base64'))
    expect(report).toMatchObject({
      kind: 'animated', canvas: { width: 8, height: 8 }, trailingBytes: 0,
      animation: { durationMs: 600, loopCount: 2, backgroundRgba: '#ffffffff' },
    })
    if (report.kind !== 'animated') throw new Error('Expected an animated WebP')
    expect(report.frames.map(({ codec, startMs, durationMs, blend }) => [codec, startMs, durationMs, blend])).toEqual([
      ['VP8L', 0, 200, 'replace'], ['VP8L', 200, 200, 'alpha'], ['VP8L', 400, 200, 'alpha'],
    ])
  })

  it('reads still-image flags and sizes without depending on the backing buffer offset', () => {
    const file = webp(lossless, unknown)
    const padded = Buffer.concat([Buffer.of(1, 2, 3), file, Buffer.of(4)])
    expect(inspectWebp(padded.subarray(3))).toEqual({
      kind: 'still', canvas: { width: 2, height: 2 }, byteLength: file.length + 1, trailingBytes: 1,
      image: { codec: 'VP8L', width: 2, height: 2, alphaHint: true },
    })
    expect(inspectWebp(webp(lossy))).toMatchObject({ kind: 'still', image: { codec: 'VP8', alphaHint: false } })
    expect(inspectWebp(webp(canvas(2, 2, 16), chunk('ALPH', Buffer.of(0, 255)), lossy)))
      .toMatchObject({ kind: 'still', image: { codec: 'VP8', width: 2, height: 2, alphaHint: true } })
  })

  it('preserves exact zero and maximal frame delays, offsets and independent compositing flags', () => {
    const file = webp(canvas(6, 4), animation, frame(4, 2, 0, 3, lossy, unknown),
      frame(0, 2, 0xffffff, 0, lossless), frame(0, 0, 15, 0, lossless))
    expect(inspectWebp(file)).toMatchObject({
      kind: 'animated', animation: { durationMs: 0xffffff + 15, loopCount: 0, backgroundRgba: '#11223344' },
      frames: [
        { index: 1, x: 4, y: 2, width: 2, height: 2, startMs: 0, durationMs: 0, blend: 'replace', disposal: 'background', codec: 'VP8' },
        { index: 2, x: 0, y: 2, startMs: 0, durationMs: 0xffffff, blend: 'alpha', disposal: 'keep', codec: 'VP8L' },
        { index: 3, startMs: 0xffffff, durationMs: 15 },
      ],
    })
  })

  it.each([
    ['not a WebP file', Buffer.from('RIFF----WAVE'), 'signature', 0],
    ['length extending past EOF', webp(lossless).subarray(0, -1), 'riffLength', 0],
    ['oversized canvas area', webp(canvas(65536, 65536)), 'canvas', 12],
    ['missing animation header', webp(canvas(2, 2), frame(0, 0, 20, 0, lossless)), 'animation', 30],
    ['missing frame', webp(canvas(2, 2), animation), 'animation', 44],
    ['frame outside canvas', webp(canvas(2, 2), animation, frame(2, 0, 1, 0, lossless)), 'frameBounds', 44],
    ['frame without bitstream', webp(canvas(2, 2), animation, frame(0, 0, 10, 0, unknown)), 'image', 44],
    ['mismatched static canvas', webp(canvas(3, 2, 0), lossless), 'image', 30],
    ['invalid image marker', webp(chunk('VP8L', Buffer.of(0, 1, 2, 3, 4))), 'image', 12],
    ['nonzero RIFF padding', webp(lossless, Buffer.concat([unknown.subarray(0, -1), Buffer.of(9)])), 'padding', 35],
    ['incomplete frame subchunk header', webp(canvas(2, 2), animation, frame(0, 0, 10, 0, lossy, Buffer.alloc(2))), 'chunkBounds', 86],
  ] as const)('rejects %s with a byte offset', (_label, bytes, code, offset) => {
    expect(() => inspectWebp(bytes)).toThrow(expect.objectContaining({ code, offset }))
  })

  it('enforces the exact file, chunk and frame limits', () => {
    expect(() => inspectWebp(Buffer.alloc(WEBP_MAX_BYTES + 1))).toThrow(expect.objectContaining({ code: 'size' }))
    const still = webp(lossless)
    const exact = Buffer.alloc(WEBP_MAX_BYTES)
    still.copy(exact)
    expect(inspectWebp(exact).trailingBytes).toBe(WEBP_MAX_BYTES - still.length)

    const validFrame = frame(0, 0, 25, 0, lossless)
    const frames = Array<Buffer>(WEBP_MAX_FRAMES).fill(validFrame)
    const beforeFrames = [canvas(2, 2), animation]
    expect(inspectWebp(webp(...beforeFrames, ...frames))).toMatchObject({ animation: { durationMs: 12500 } })
    expect(() => inspectWebp(webp(...beforeFrames, ...frames, validFrame))).toThrow(expect.objectContaining({ code: 'frameLimit' }))

    const parts = Array<Buffer>(WEBP_MAX_CHUNKS - 4).fill(unknown)
    expect(inspectWebp(webp(...beforeFrames, frame(0, 0, 25, 0, lossless, ...parts))).kind).toBe('animated')
    expect(() => inspectWebp(webp(...beforeFrames, frame(0, 0, 25, 0, lossless, ...parts, unknown))))
      .toThrow(expect.objectContaining({ code: 'chunkLimit' }))
  })
})
