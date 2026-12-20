// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { HEX_BLOCK_BYTES, parseHexOffset, readHexBlock } from '../hex-file-viewer'

describe('parseHexOffset', () => {
  it.each([
    ['0', 0], [' 000128 ', 128], ['0x80', 128], ['0X00Af', 175],
    ['0x1fffffffffffff', Number.MAX_SAFE_INTEGER],
  ])('accepts %j as offset %d', (input, offset) => {
    expect(parseHexOffset(input)).toBe(offset)
  })

  it.each(['', '-1', '+1', '1.5', '1e3', '0x', '0x1g', '1 2', '0b11', '9007199254740992', '0x20000000000000'])(
    'rejects %j', input => expect(parseHexOffset(input)).toBeNull(),
  )
})

describe('readHexBlock', () => {
  it('formats exact byte values, printable ASCII, and a padded partial row', async () => {
    const file = new Blob([new Uint8Array([0x00, 0x1f, 0x20, 0x2e, 0x41, 0x7e, 0x7f, 0xc3, 0xa9])])
    expect(await readHexBlock(file, 0)).toEqual({
      offset: 0,
      end: 9,
      dump: '00000000  00 1f 20 2e 41 7e 7f c3  |.. .A~..|\n' +
        `00000008  ${'a9'.padEnd(23)}  |.|\n`,
    })
  })

  it('reads only the requested block and clips a block at the end of the file', async () => {
    const file = new Blob([new Uint8Array(500).fill(0x61)])
    const slice = vi.spyOn(file, 'slice')
    const readAll = vi.spyOn(file, 'arrayBuffer')
    const block = await readHexBlock(file, 23)
    expect(block).toMatchObject({ offset: 23, end: 23 + HEX_BLOCK_BYTES })
    expect(block.dump.trimEnd().split('\n')).toHaveLength(16)
    expect(block.dump).toMatch(/^00000017  61 61 61 61 61 61 61 61  \|aaaaaaaa\|/)
    expect(slice).toHaveBeenNthCalledWith(1, 23, 151)
    const last = await readHexBlock(file, 499)
    expect(last.end).toBe(500)
    expect(last.dump).toMatch(/^000001f3  61 +\|a\|\n$/)
    expect(slice).toHaveBeenNthCalledWith(2, 499, 500)
    expect(readAll).not.toHaveBeenCalled()
  })

  it('keeps offsets beyond 32 bits exact without allocating a large file', async () => {
    const offset = 0x100000000
    const slice = vi.fn(() => new Blob([new Uint8Array([0xff])]))
    const file = { size: offset + 1, slice } as unknown as Blob
    const block = await readHexBlock(file, offset)
    expect(slice).toHaveBeenCalledWith(offset, offset + 1)
    expect(block.dump).toMatch(/^100000000  ff +\|\.\|\n$/)
  })

  it('rejects invalid bounds, empty files and incomplete reads', async () => {
    const file = new Blob(['abc'])
    const slice = vi.spyOn(file, 'slice')
    for (const offset of [-1, 0.5, 3, Infinity, NaN]) {
      await expect(readHexBlock(file, offset)).rejects.toBeInstanceOf(RangeError)
    }
    expect(slice).not.toHaveBeenCalled()
    await expect(readHexBlock(new Blob(), 0)).rejects.toBeInstanceOf(RangeError)
    slice.mockReturnValue(new Blob(['ab']))
    await expect(readHexBlock(file, 0)).rejects.toThrow('Incomplete file read')
  })
})
