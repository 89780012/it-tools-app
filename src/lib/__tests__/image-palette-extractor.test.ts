import { describe, expect, it } from 'vitest'
import { extractPalette, imageMimeType, paletteCss, paletteSampleDimensions, samplePaletteImage } from '../image-palette-extractor'

const pixels = (...rgba: number[][]) => new Uint8ClampedArray(rgba.flat())

describe('image palette', () => {
  it('sorts swatches by share and exports CSS custom properties', () => {
    const red = [255, 0, 0, 255]
    const colors = extractPalette(pixels(red, red, red, [0, 0, 255, 255]), 6)
    expect(colors).toEqual([{ hex: '#FF0000', share: 0.75 }, { hex: '#0000FF', share: 0.25 }])
    expect(paletteCss(colors)).toBe(':root {\n  --image-color-1: #FF0000;\n  --image-color-2: #0000FF;\n}\n')
  })

  it('drops alpha 127 and counts alpha 128 without blending with a background', () => {
    expect(extractPalette(pixels([255, 255, 255, 127], [0, 255, 0, 128], [0, 255, 0, 255]), 6))
      .toEqual([{ hex: '#00FF00', share: 1 }])
    expect(() => extractPalette(pixels([12, 34, 56, 127]), 6)).toThrow(expect.objectContaining({ code: 'transparent' }))
  })

  it('weights nearby colors by the actual pixel counts and respects the maximum', () => {
    const data = pixels([0, 0, 0, 255], [0, 0, 0, 255], [6, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255])
    expect(extractPalette(data, 2)).toEqual([{ hex: '#020040', share: 0.8 }, { hex: '#FF0000', share: 0.2 }])
    expect(extractPalette(data, 12)).toEqual([
      { hex: '#020000', share: 0.6 }, { hex: '#0000FF', share: 0.2 }, { hex: '#FF0000', share: 0.2 },
    ])
  })

  it('caps a gradient at twelve distinct swatches and retains the full share', () => {
    const gradient = pixels(...Array.from({ length: 32 }, (_, index) => [index * 8, 0, 0, 255]))
    const colors = extractPalette(gradient, 12)
    expect(colors).toHaveLength(12)
    expect(new Set(colors.map(color => color.hex)).size).toBe(12)
    expect(colors.reduce((total, color) => total + color.share, 0)).toBe(1)
  })

  it('limits sampling to 256 pixels per side and retains thin images', () => {
    expect(paletteSampleDimensions(256, 129)).toEqual({ width: 256, height: 129 })
    expect(paletteSampleDimensions(4096, 2048)).toEqual({ width: 256, height: 128 })
    expect(paletteSampleDimensions(1, 4096)).toEqual({ width: 1, height: 256 })
    expect(() => paletteSampleDimensions(4097, 1)).toThrow(expect.objectContaining({ code: 'dimensions' }))
  })

  it('accepts the three supported signatures and rejects a partial PNG or non-WebP RIFF', () => {
    expect(imageMimeType(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10))).toBe('image/png')
    expect(imageMimeType(Uint8Array.of(255, 216, 255))).toBe('image/jpeg')
    expect(imageMimeType(Uint8Array.from(Buffer.from('RIFF\x04\0\0\0WEBP')))).toBe('image/webp')
    expect(imageMimeType(Uint8Array.of(137, 80, 78, 71))).toBeUndefined()
    expect(imageMimeType(Uint8Array.from(Buffer.from('RIFF\x04\0\0\0WAVE')))).toBeUndefined()
  })

  it('rejects a file above the byte limit before reading or decoding it', async () => {
    const source = new File([new Uint8Array(8 * 1024 ** 2 + 1)], 'large.png')
    await expect(samplePaletteImage(source, new AbortController().signal)).rejects.toMatchObject({ code: 'fileSize' })
  })
})
