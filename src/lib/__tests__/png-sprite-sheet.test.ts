// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PNG_EXAMPLE } from '../png-chunk-inspector'
import { PNG_HEADER_BYTES } from '../png-header'
import { planSpriteSheet, spriteLimits } from '../png-sprite-sheet'

// The planner reads IHDR only. The browser test exercises pixel decoding.
function source(name: string, width: number, height: number, size = PNG_HEADER_BYTES) {
  const header = PNG_EXAMPLE.slice(0, PNG_HEADER_BYTES)
  const view = new DataView(header.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return new File([header, new Uint8Array(size - header.length)], name)
}

function plan(files: File[], columns = '2', gap = '4') {
  return planSpriteSheet(files, columns, gap, new AbortController().signal)
}

describe('PNG sprite sheet layout and preflight', () => {
  it('uses the maximum width and height independently and keeps both duplicate names', async () => {
    const report = await plan([
      source('icon.png', 9, 3), source('icon.png', 4, 7), source('跳跃.png', 8, 2),
    ], ' ٢ ', '३')
    expect(report).toEqual({
      image: 'sprite-sheet.png', width: 21, height: 17, columns: 2, rows: 2,
      cellWidth: 9, cellHeight: 7, gap: 3,
      sprites: [
        { name: 'icon.png', x: 0, y: 0, width: 9, height: 3 },
        { name: 'icon.png', x: 12, y: 0, width: 4, height: 7 },
        { name: '跳跃.png', x: 0, y: 10, width: 8, height: 2 },
      ],
    })
  })

  it('omits empty columns and gaps along the outside edges', async () => {
    await expect(plan([source('only.png', 5, 6)], '32', '128'))
      .resolves.toMatchObject({ width: 5, height: 6, columns: 1, rows: 1, sprites: [{ x: 0, y: 0 }] })
  })

  it('accepts 32 files and a 4096 × 4096 sheet, rejecting one pixel beyond it in either direction', async () => {
    const icon = source('tile.png', 128, 128)
    const maximumCount = Array<File>(spriteLimits.files).fill(icon)
    await expect(plan(maximumCount, '32', '0'))
      .resolves.toMatchObject({ width: 4096, height: 128, columns: 32, rows: 1 })
    await expect(plan([...maximumCount, icon])).rejects.toMatchObject({ code: 'count' })

    const large = source('large.png', 2048, 2048)
    const batch = [large, large, large, large]
    await expect(plan(batch, '2', '0')).resolves.toMatchObject({ width: 4096, height: 4096 })
    await expect(plan(batch.slice(0, 2), '2', '1')).rejects.toMatchObject({ code: 'sheetSize' })
    await expect(plan(batch.slice(0, 2), '1', '1')).rejects.toMatchObject({ code: 'sheetSize' })
  })

  it('enforces compressed size limits and identifies the failing file', async () => {
    const perFile = spriteLimits.fileMiB * 1024 * 1024
    const atLimit = source('limit.png', 1, 1, perFile)
    await expect(plan(Array<File>(4).fill(atLimit))).resolves.toMatchObject({ rows: 2 })
    await expect(plan([...Array<File>(4).fill(atLimit), source('extra.png', 1, 1)]))
      .rejects.toMatchObject({ code: 'totalSize' })
    await expect(plan([source('large.png', 1, 1, perFile + 1)]))
      .rejects.toMatchObject({ code: 'fileSize', filename: 'large.png' })
    await expect(plan([source('wide.png', 2049, 1)]))
      .rejects.toMatchObject({ code: 'sourceSize', filename: 'wide.png' })
  })

  it('rejects empty selections, disguised input and invalid PNG dimensions', async () => {
    await expect(plan([])).rejects.toMatchObject({ code: 'empty' })
    const invalid = [
      new File(['not a PNG'], 'disguised.png', { type: 'image/png' }),
      new File([PNG_EXAMPLE.slice(0, 32)], 'truncated.png'),
      source('zero.png', 0, 1),
    ]
    for (const file of invalid) {
      await expect(plan([source('valid.png', 1, 1), file])).rejects.toMatchObject({ code: 'png', filename: file.name })
    }
  })

  it.each([
    ['0', '4', 'columns'], ['33', '4', 'columns'], ['2e0', '4', 'columns'],
    ['2', '', 'gap'], ['2', '-1', 'gap'], ['2', '2.5', 'gap'], ['2', '129', 'gap'],
  ])('rejects invalid settings %s and %s', async (columns, gap, code) => {
    await expect(plan([source('valid.png', 1, 1)], columns, gap)).rejects.toMatchObject({ code })
  })

  it('stops planning a canceled batch', async () => {
    const controller = new AbortController()
    const pending = planSpriteSheet([source('valid.png', 1, 1)], '1', '0', controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
})
