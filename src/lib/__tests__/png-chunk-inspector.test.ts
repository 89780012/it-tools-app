import { describe, expect, it } from 'vitest'
import { inspectPng, PNG_EXAMPLE, PNG_MAX_BYTES, PNG_MAX_CHUNKS } from '../png-chunk-inspector'

const signature = PNG_EXAMPLE.slice(0, 8)
const ihdr = PNG_EXAMPLE.slice(8, 33)
const text = PNG_EXAMPLE.slice(33, 63)
const idat = PNG_EXAMPLE.slice(63, 92)
const iend = PNG_EXAMPLE.slice(92)

function join(...parts: Uint8Array[]) {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

describe('PNG chunk inspector', () => {
  it('reads the header and calculates CRCs over the chunk types and payloads', () => {
    const report = inspectPng(join(Uint8Array.of(255), PNG_EXAMPLE).subarray(1))
    expect(report).toMatchObject({
      byteLength: 104,
      header: { width: 2, height: 1, colorType: 6, bitDepth: 8, interlace: 'none' },
      crcMismatches: 0,
      trailingBytes: 0,
    })
    expect(report.chunks.map(chunk => [chunk.type, chunk.offset, chunk.length, chunk.computedCrc])).toEqual([
      ['IHDR', 8, 13, 'F4227F8A'],
      ['tEXt', 33, 18, 'F6A35C35'],
      ['IDAT', 63, 17, '99B446E5'],
      ['IEND', 92, 0, 'AE426082'],
    ])
    expect(report.chunks.every(chunk => chunk.crcMatches && chunk.storedCrc === chunk.computedCrc)).toBe(true)
  })

  it('keeps a report for CRC discrepancies and bytes after IEND', () => {
    const bytes = join(PNG_EXAMPLE, Uint8Array.of(1, 2))
    bytes[62] ^= 1
    const report = inspectPng(bytes)
    expect(report).toMatchObject({ crcMismatches: 1, trailingBytes: 2 })
    expect(report.chunks[1]).toMatchObject({ crcMatches: false, storedCrc: 'F6A35C34', computedCrc: 'F6A35C35' })
    expect(report.chunks.at(-1)?.type).toBe('IEND')
  })

  it('recognizes Adam7 and accepts consecutive IDAT chunks and additional chunk types', () => {
    const interlaced = ihdr.slice()
    interlaced[20] = 1
    const ancillary = text.slice()
    ancillary.set(new TextEncoder().encode('acTL'), 4)
    const report = inspectPng(join(signature, interlaced, ancillary, idat, idat, iend))
    expect(report.header.interlace).toBe('Adam7')
    expect(report.chunks.map(chunk => chunk.type)).toEqual(['IHDR', 'acTL', 'IDAT', 'IDAT', 'IEND'])
  })

  it.each([
    { bytes: new Uint8Array(), code: 'signature', offset: 0 },
    { bytes: PNG_EXAMPLE.slice(0, -1), code: 'truncated', offset: 92 },
    { bytes: join(signature, idat, iend), code: 'header', offset: 8 },
    { bytes: join(signature, ihdr, ihdr, idat, iend), code: 'duplicateHeader', offset: 33 },
    { bytes: join(signature, ihdr, iend), code: 'missingIdat', offset: 33 },
    { bytes: join(signature, ihdr, idat, text, idat, iend), code: 'splitIdat', offset: 92 },
    { bytes: join(signature, ihdr, idat), code: 'missingEnd', offset: 62 },
  ])('rejects $code at offset $offset', ({ bytes, code, offset }) => {
    expect(() => inspectPng(bytes)).toThrow(expect.objectContaining({ code, offset }))
  })

  it('validates unsigned lengths, chunk IDs, and the IHDR and IEND payloads', () => {
    const bytes = PNG_EXAMPLE.slice()
    const view = new DataView(bytes.buffer)
    view.setUint32(33, 0xffffffff)
    expect(() => inspectPng(bytes)).toThrow(expect.objectContaining({ code: 'truncated', offset: 33 }))
    view.setUint32(33, 18)
    bytes[37] = 42
    expect(() => inspectPng(bytes)).toThrow(expect.objectContaining({ code: 'type', offset: 33 }))
    view.setUint32(16, 0x80000000)
    expect(() => inspectPng(bytes)).toThrow(expect.objectContaining({ code: 'header', offset: 8 }))
    view.setUint32(16, 1)
    bytes[24] = 4 // RGBA allows only 8- or 16-bit samples.
    expect(() => inspectPng(bytes)).toThrow(expect.objectContaining({ code: 'header', offset: 8 }))
    const nonemptyEnd = text.slice()
    nonemptyEnd.set(iend.subarray(4, 8), 4)
    expect(() => inspectPng(join(signature, ihdr, idat, nonemptyEnd)))
      .toThrow(expect.objectContaining({ code: 'badEnd', offset: 62 }))
  })

  it('accepts exact limits and rejects over-limit files and chunk counts', () => {
    const bytes = new Uint8Array(PNG_MAX_BYTES)
    bytes.set(PNG_EXAMPLE)
    expect(inspectPng(bytes).trailingBytes).toBe(PNG_MAX_BYTES - PNG_EXAMPLE.length)
    expect(() => inspectPng(new Uint8Array(PNG_MAX_BYTES + 1)))
      .toThrow(expect.objectContaining({ code: 'size' }))
    const ancillary = Array.from({ length: PNG_MAX_CHUNKS - 3 }, () => text)
    expect(inspectPng(join(signature, ihdr, ...ancillary, idat, iend)).chunks).toHaveLength(PNG_MAX_CHUNKS)
    expect(() => inspectPng(join(signature, ihdr, ...ancillary, text, idat, iend)))
      .toThrow(expect.objectContaining({ code: 'chunkLimit' }))
  })
})
