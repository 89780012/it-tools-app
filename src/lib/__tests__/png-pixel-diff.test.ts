// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { calculateCrc } from '../crc'
import { inspectPng, PNG_EXAMPLE } from '../png-chunk-inspector'
import {
  diffPngPixels, parsePngDiffTolerance, PNG_DIFF_FILE_MIB, PNG_DIFF_MAX_CHUNKS, PNG_DIFF_MAX_SIDE, validateDiffPng,
} from '../png-pixel-diff'

function pixels(width: number, height: number, values: number[]): ImageData {
  return { width, height, data: Uint8ClampedArray.from(values), colorSpace: 'srgb' }
}

function makeChunk(type: string, data = new Uint8Array()) {
  const bytes = new Uint8Array(12 + data.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(new TextEncoder().encode(type), 4)
  bytes.set(data, 8)
  view.setUint32(8 + data.length, Number(calculateCrc(bytes.subarray(4, -4)).crc32.decimal))
  return bytes
}

const asPng = (...parts: BlobPart[]) => new File(parts, 'sample.png', { type: 'image/png' })
const signal = new AbortController().signal

describe('PNG pixel difference', () => {
  it('reports an inclusive rectangle and writes an aligned RGBA mask for separated changes', () => {
    const data = Array.from({ length: 12 }, () => [10, 20, 30, 255]).flat()
    const changed = data.slice()
    changed[4] = 130 // (1, 0)
    changed[34] = 180 // (0, 2)
    const { mask, report } = diffPngPixels(pixels(4, 3, data), pixels(4, 3, changed), 0)
    expect(report).toEqual({
      width: 4, height: 3, tolerance: 0, changedPixels: 2, totalPixels: 12,
      changedRatio: 2 / 12, bounds: { x: 0, y: 0, width: 2, height: 3 },
    })
    const expected = new Uint8ClampedArray(48)
    expected.set([255, 0, 128, 255], 4)
    expected.set([255, 0, 128, 255], 32)
    expect(mask).toEqual(expected)
  })

  it('ignores hidden RGB and counts differences in weighted RGB or opacity above tolerance', () => {
    const before = pixels(4, 1, [255, 150, 0, 0, 100, 0, 0, 128, 100, 0, 0, 128, 0, 0, 0, 127])
    const after = pixels(4, 1, [0, 0, 255, 0, 102, 0, 0, 128, 101, 0, 0, 128, 0, 0, 0, 129])
    // A 2-step red delta weighted by 128/255 is just above 1. A 1-step delta is below 1.
    expect(diffPngPixels(before, after, 1).report).toMatchObject({
      changedPixels: 2, bounds: { x: 1, y: 0, width: 3, height: 1 },
    })
    const identical = diffPngPixels(before, after, 2)
    expect(identical.report).toMatchObject({ changedPixels: 0, changedRatio: 0, bounds: null })
    expect(identical.mask).toEqual(new Uint8ClampedArray(16))
  })

  it('treats a difference equal to tolerance as unchanged, including the full 255 range', () => {
    const before = pixels(1, 1, [0, 0, 0, 255])
    const after = pixels(1, 1, [0, 255, 0, 255])
    expect(diffPngPixels(before, after, 254).report.bounds).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(diffPngPixels(before, after, 255).report.bounds).toBeNull()
    expect(() => diffPngPixels(before, pixels(1, 2, Array(8).fill(0)), 0)).toThrowError(
      expect.objectContaining({ code: 'dimensions', field: 'candidate' }),
    )
  })

  it.each([['0', 0], [' ２５５ ', 255], ['١٢', 12], ['१२', 12]])('accepts tolerance %s', (value, expected) => {
    expect(parsePngDiffTolerance(value)).toBe(expected)
  })

  it.each(['', '  ', '-1', '0.5', '1e2', '256', '1,0'])('rejects invalid tolerance %j', value => {
    expect(() => parsePngDiffTolerance(value)).toThrowError(expect.objectContaining({ code: 'tolerance', field: 'tolerance' }))
  })
})

describe('PNG input validation', () => {
  it('accepts a static PNG including ordinary ancillary chunks', async () => {
    await expect(validateDiffPng(asPng(PNG_EXAMPLE.slice()), 'reference', signal)).resolves.toEqual({ width: 2, height: 1 })
  })

  it('validates content, checksums and the end of the file', async () => {
    const badChecksum = PNG_EXAMPLE.slice()
    badChecksum[29] ^= 1
    for (const input of [asPng('not a PNG'), asPng(badChecksum), asPng(PNG_EXAMPLE.slice(), 'extra'), asPng(PNG_EXAMPLE.slice(0, -1))]) {
      await expect(validateDiffPng(input, 'candidate', signal)).rejects.toMatchObject({ code: 'invalidImage', field: 'candidate' })
    }
  })

  it('rejects an animation control chunk in an otherwise valid PNG', async () => {
    const control = makeChunk('acTL', new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]))
    const file = asPng(PNG_EXAMPLE.slice(0, 33), control, PNG_EXAMPLE.slice(33))
    await expect(validateDiffPng(file, 'reference', signal)).rejects.toMatchObject({ code: 'animated', field: 'reference' })
  })

  it('caps file bytes, decoded side length and chunk count before decoding', async () => {
    const bigFile = asPng(new Uint8Array(PNG_DIFF_FILE_MIB * 1024 * 1024 + 1))
    await expect(validateDiffPng(bigFile, 'reference', signal)).rejects.toMatchObject({ code: 'fileSize' })
    const bigHeader = PNG_EXAMPLE.slice(0, 33)
    new DataView(bigHeader.buffer).setUint32(16, PNG_DIFF_MAX_SIDE + 1)
    await expect(validateDiffPng(asPng(bigHeader), 'candidate', signal)).rejects.toMatchObject({ code: 'imageSize' })
    const extra = makeChunk('tEXt', new TextEncoder().encode('Comment\0fixture'))
    const manyChunks = asPng(PNG_EXAMPLE.slice(0, 33), ...Array(PNG_DIFF_MAX_CHUNKS).fill(extra), PNG_EXAMPLE.slice(33))
    await expect(validateDiffPng(manyChunks, 'candidate', signal)).rejects.toMatchObject({ code: 'chunkLimit' })
  })

  it('accepts valid files with many small chunks while preserving the inspector limit', async () => {
    const padding = makeChunk('tEXt', new TextEncoder().encode('Comment\0fixture'))
    const file = asPng(PNG_EXAMPLE.slice(0, 33), ...Array(PNG_DIFF_MAX_CHUNKS - 4).fill(padding), PNG_EXAMPLE.slice(33))
    await expect(validateDiffPng(file, 'candidate', signal)).resolves.toEqual({ width: 2, height: 1 })
    const bytes = new Uint8Array(await file.arrayBuffer())
    expect(() => inspectPng(bytes)).toThrowError(expect.objectContaining({ code: 'chunkLimit' }))
  })

  it('honors cancellation without treating it as an invalid file', async () => {
    const signal = AbortSignal.abort()
    await expect(validateDiffPng(asPng(PNG_EXAMPLE.slice()), 'reference', signal)).rejects.toBe(signal.reason)
  })
})
