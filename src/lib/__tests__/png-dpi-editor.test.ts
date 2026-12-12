import { describe, expect, it } from 'vitest'
import { calculateCrc } from '../crc'
import { inspectPng, PNG_EXAMPLE, PNG_MAX_BYTES, PNG_MAX_CHUNKS } from '../png-chunk-inspector'
import { readPngDensity, writePngDensity } from '../png-dpi-editor'

const header = PNG_EXAMPLE.subarray(0, 33)
const text = PNG_EXAMPLE.subarray(33, 63)
const idat = PNG_EXAMPLE.subarray(63, 92)
const end = PNG_EXAMPLE.subarray(92)

function chunk(type: string, payload: Uint8Array) {
  const bytes = new Uint8Array(12 + payload.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, payload.length)
  bytes.set(new TextEncoder().encode(type), 4)
  bytes.set(payload, 8)
  view.setUint32(bytes.length - 4, Number(calculateCrc(bytes.subarray(4, -4)).crc32.decimal))
  return bytes
}

function physicalDensity(x: number, y: number, unit: number) {
  const data = new Uint8Array(9)
  const view = new DataView(data.buffer)
  view.setUint32(0, x)
  view.setUint32(4, y)
  view.setUint8(8, unit)
  return chunk('pHYs', data)
}

const join = (...parts: Uint8Array[]) => Uint8Array.from(Buffer.concat(parts))

describe('PNG print resolution', () => {
  it('inserts exactly one correctly encoded pHYs chunk without changing any other bytes', () => {
    const subarray = join(Uint8Array.of(0), PNG_EXAMPLE, Uint8Array.of(0)).subarray(1, -1)
    const source = readPngDensity(subarray)
    expect(source).toMatchObject({ width: 2, height: 1, density: undefined })
    const { bytes, dpi, pixelsPerMeter } = writePngDensity(source, '300')
    expect(dpi).toBe(300)
    expect(pixelsPerMeter).toBe(11811)
    expect(Buffer.from(bytes.subarray(33, 54)).toString('hex')).toBe('000000097048597300002e2300002e230178a53f76')
    expect(join(bytes.subarray(0, 33), bytes.subarray(54))).toEqual(PNG_EXAMPLE)
    expect(subarray).toEqual(PNG_EXAMPLE)
    expect(inspectPng(bytes).crcMismatches).toBe(0)
  })

  it.each([[0, 'aspect'], [1, 'meter']])('reads asymmetric values with unit %i and replaces them in place', (unit, label) => {
    const previous = physicalDensity(2000, 4000, Number(unit))
    const source = readPngDensity(join(header, text, previous, idat, end))
    expect(source.density).toEqual({ x: 2000, y: 4000, unit: label, offset: 63 })
    const { bytes } = writePngDensity(source, ' ٦٠٠ ')
    expect(bytes.length).toBe(source.bytes.length)
    expect(readPngDensity(bytes).density).toEqual({ x: 23622, y: 23622, unit: 'meter', offset: 63 })
    expect(bytes.subarray(0, 63)).toEqual(source.bytes.subarray(0, 63))
    expect(bytes.subarray(84)).toEqual(source.bytes.subarray(84))
  })

  it('leaves all animation chunks and frame data intact', () => {
    const frames = chunk('acTL', Buffer.from('0000000200000000', 'hex'))
    const first = chunk('fcTL', Buffer.from('00000000000000020000000100000000000000000001000a0000', 'hex'))
    const second = chunk('fcTL', Buffer.from('00000001000000020000000100000000000000000001000a0000', 'hex'))
    const frameData = chunk('fdAT', join(Uint8Array.of(0, 0, 0, 2), idat.subarray(8, -4)))
    const input = join(header, frames, first, idat, second, frameData, end)
    const { bytes } = writePngDensity(readPngDensity(input), '96')
    expect(join(bytes.subarray(0, 33), bytes.subarray(54))).toEqual(input)
    expect(inspectPng(bytes).chunks.map(({ type }) => type)).toEqual(['IHDR', 'pHYs', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'IEND'])
  })

  it('reports the first damaged chunk and refuses structurally invalid input', () => {
    const damaged = PNG_EXAMPLE.slice()
    damaged[62] ^= 1
    expect(() => readPngDensity(damaged)).toThrow(expect.objectContaining({ code: 'crc', offset: 33 }))
    expect(() => readPngDensity(PNG_EXAMPLE.subarray(0, -1))).toThrow(expect.objectContaining({ code: 'truncated', offset: 92 }))
    expect(() => readPngDensity(join(PNG_EXAMPLE, Uint8Array.of(1)))).toThrow(expect.objectContaining({ code: 'trailing', offset: 104 }))
    const density = physicalDensity(1, 1, 0)
    expect(() => readPngDensity(join(header, density, density, idat, end))).toThrow(expect.objectContaining({ code: 'duplicate', offset: 54 }))
    expect(() => readPngDensity(join(header, idat, density, end))).toThrow(expect.objectContaining({ code: 'order', offset: 62 }))
    expect(() => readPngDensity(join(header, physicalDensity(1, 1, 2), idat, end))).toThrow(expect.objectContaining({ code: 'density', offset: 33 }))
    expect(() => readPngDensity(join(header, chunk('pHYs', new Uint8Array(8)), idat, end))).toThrow(expect.objectContaining({ code: 'density', offset: 33 }))
  })

  it('enforces input byte and chunk boundaries', () => {
    const payload = new Uint8Array(PNG_MAX_BYTES - header.length - idat.length - end.length - 12)
    const limitPng = join(header, chunk('tEXt', payload), idat, end)
    expect(readPngDensity(limitPng).bytes.length).toBe(PNG_MAX_BYTES)
    expect(() => readPngDensity(join(limitPng, Uint8Array.of(0)))).toThrow(expect.objectContaining({ code: 'size' }))
    const textChunks = Array.from({ length: PNG_MAX_CHUNKS - 3 }, () => text)
    expect(readPngDensity(join(header, ...textChunks, idat, end)).density).toBeUndefined()
    expect(() => readPngDensity(join(header, ...textChunks, text, idat, end))).toThrow(expect.objectContaining({ code: 'chunkLimit' }))
  })

  it.each(['', '0', '12001', '120000', '300.5', '-300', '3e2', '+300', '00 300'])('rejects %j as a target', input => {
    expect(() => writePngDensity(readPngDensity(PNG_EXAMPLE), input)).toThrow(expect.objectContaining({ code: 'dpi' }))
  })

  it.each([['1', 39], ['１２０００', 472441]])('converts the boundary target %s to %i px/m', (input, density) => {
    expect(writePngDensity(readPngDensity(PNG_EXAMPLE), input).pixelsPerMeter).toBe(density)
  })
})
