// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PNG_SIGNATURE } from '../png-header'
import { convertPngToIco, fitIcon, icoLimits, packPngFrames, readIcoSource } from '../png-to-ico'

function header(width: number, height: number) {
  const bytes = new Uint8Array(33)
  bytes.set(PNG_SIGNATURE)
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  view.setUint32(12, 0x49484452) // IHDR
  view.setUint32(16, width)
  view.setUint32(20, height)
  bytes.set([8, 6], 24)
  return bytes
}

describe('PNG to ICO', () => {
  it('centers landscape and portrait sources, including odd padding and thin images', () => {
    expect(fitIcon(96, 64, 32)).toEqual({ x: 0, y: 5, width: 32, height: 21 })
    expect(fitIcon(64, 96, 32)).toEqual({ x: 5, y: 0, width: 21, height: 32 })
    expect(fitIcon(1, 2048, 16)).toEqual({ x: 7, y: 0, width: 1, height: 16 })
  })

  it('validates the PNG header and source limits before decoding', async () => {
    await expect(readIcoSource(new Blob([header(2048, 1)]))).resolves.toEqual({ width: 2048, height: 1 })
    await expect(readIcoSource(new Blob([header(1, 2049)]))).rejects.toMatchObject({ code: 'dimensions' })
    await expect(readIcoSource(new Blob([header(0, 12)]))).rejects.toMatchObject({ code: 'png' })
    await expect(readIcoSource(new Blob([header(16, 16).slice(0, 32)]))).rejects.toMatchObject({ code: 'png' })
    const max = icoLimits.fileMiB * 1024 ** 2
    const payload = new Uint8Array(max - 33)
    await expect(readIcoSource(new Blob([header(16, 16), payload]))).resolves.toMatchObject({ width: 16 })
    await expect(readIcoSource(new Blob([header(16, 16), payload, 'x']))).rejects.toMatchObject({ code: 'fileSize' })
  })

  it('rejects missing input, invalid size selections and aborted jobs', async () => {
    const signal = new AbortController().signal
    const file = new Blob([header(16, 16)])
    await expect(convertPngToIco(null, [16], signal)).rejects.toMatchObject({ code: 'missing' })
    for (const sizes of [[], [16, 16], [255], [16, 24]]) {
      await expect(convertPngToIco(file, sizes, signal)).rejects.toMatchObject({ code: 'sizes' })
    }
    await expect(convertPngToIco(file, [16], AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('writes little-endian ICO directory entries and preserves frame payloads', async () => {
    const ico = packPngFrames([{ size: 16, png: new Blob(['abc']) }, { size: 256, png: new Blob(['de']) }])
    expect(ico.type).toBe('image/vnd.microsoft.icon')
    const header = new Uint8Array(await ico.slice(0, 38).arrayBuffer())
    expect([...header]).toEqual([
      0, 0, 1, 0, 2, 0,
      16, 16, 0, 0, 1, 0, 32, 0, 3, 0, 0, 0, 38, 0, 0, 0,
      0, 0, 0, 0, 1, 0, 32, 0, 2, 0, 0, 0, 41, 0, 0, 0,
    ])
    expect(await ico.slice(38).text()).toBe('abcde')
  })
})
