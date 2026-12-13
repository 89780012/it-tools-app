import { describe, expect, it } from 'vitest'
import { calculateSvgViewBox, svgViewBoxInputLimit, type SvgViewBoxInput } from '../svg-viewbox-calculator'

const example: SvgViewBoxInput = {
  viewBox: '-20 -10 120 60', width: '240', height: '180', fit: 'meet', alignment: 'xMidYMid',
}

describe('calculateSvgViewBox', () => {
  it('applies a centered meet with vertical letterboxing and a negative viewBox origin', () => {
    expect(calculateSvgViewBox(example)).toEqual({
      ok: true,
      report: {
        viewport: { width: 240, height: 180 },
        viewBox: { x: -20, y: -10, width: 120, height: 60 },
        preserveAspectRatio: 'xMidYMid meet',
        matrix: [2, 0, 0, 2, 40, 50],
        visibleViewBox: { x: -20, y: -10, width: 120, height: 60 },
      },
      preview: { x: 0, y: 30, width: 240, height: 120 },
    })
  })

  it('fills the viewport with slice and reports the clipped source coordinates for an edge alignment', () => {
    expect(calculateSvgViewBox({ ...example, fit: 'slice', alignment: 'xMaxYMin' })).toMatchObject({
      ok: true,
      report: {
        preserveAspectRatio: 'xMaxYMin slice',
        matrix: [3, 0, 0, 3, -60, 30],
        visibleViewBox: { x: 20, y: -10, width: 80, height: 60 },
      },
      preview: { x: -120, y: 0, width: 360, height: 180 },
    })
  })

  it('honors the vertical alignment for slice when the viewport is wider', () => {
    expect(calculateSvgViewBox({
      ...example, width: '480', height: '120', fit: 'slice', alignment: 'xMinYMid',
    })).toMatchObject({
      report: { matrix: [4, 0, 0, 4, 80, -20], visibleViewBox: { x: -20, y: 5, width: 120, height: 30 } },
    })
  })

  it('scales independently with none and disregards the alignment', () => {
    expect(calculateSvgViewBox({ ...example, fit: 'none', alignment: 'xMaxYMax' })).toMatchObject({
      ok: true,
      report: {
        preserveAspectRatio: 'none',
        matrix: [2, 0, 0, 3, 40, 30],
        visibleViewBox: { x: -20, y: -10, width: 120, height: 60 },
      },
    })
  })

  it('accepts SVG comma-wsp, signed decimals, exponents and the inclusive limits', () => {
    expect(calculateSvgViewBox({
      ...example, viewBox: ' -1e6,\t+1e6 \r\n .01 , 1000000 ', width: '1e-2', height: '1.E6',
    })).toMatchObject({
      ok: true,
      report: {
        matrix: [1, 0, 0, 1, 1_000_000, -1_000_000],
        visibleViewBox: { x: -1_000_000, y: 1_000_000, width: 0.01, height: 1_000_000 },
      },
    })
  })

  it('retains the visible width when slice crops a very long rectangle at its far edge', () => {
    const result = calculateSvgViewBox({
      ...example, viewBox: '0 0 1000000 .01', width: '.01', height: '1000000',
      fit: 'slice', alignment: 'xMaxYMax',
    })
    expect(result).toMatchObject({
      ok: true, report: { visibleViewBox: { width: 1e-10, height: 0.01 } },
      preview: { x: 0.01 - 100_000_000_000_000, y: 0, width: 100_000_000_000_000, height: 1_000_000 },
    })
  })

  it.each(['', '0 0 1', '0 0 1 1 1', '0,,0,1,1', '0 0 1 1,', '0 0 1px 1', '0\u00a00 1 1',
    'viewBox="0 0 1 1"', ' '.repeat(svgViewBoxInputLimit) + '0 0 1 1'])('rejects malformed viewBox %j', viewBox => {
    expect(calculateSvgViewBox({ ...example, viewBox })).toEqual({ ok: false, field: 'viewBox', error: 'syntax' })
  })

  it.each(['0 0 0 5', '0 0 1 -.5', '0 0 .009 5', '-1000001 0 5 5', '0 1e999 5 5', '0 0 1000001 5'])(
    'rejects invalid geometry %j', viewBox => {
      expect(calculateSvgViewBox({ ...example, viewBox })).toEqual({ ok: false, field: 'viewBox', error: 'bounds' })
    },
  )

  it.each(['', '0', '1,5', '50%', '1e999', '1000000.1', '0.009', ' '.repeat(svgViewBoxInputLimit) + '1'])(
    'attributes invalid viewport dimensions to the corresponding field (%j)', value => {
      expect(calculateSvgViewBox({ ...example, width: value })).toEqual({ ok: false, field: 'width', error: 'size' })
      expect(calculateSvgViewBox({ ...example, height: value })).toEqual({ ok: false, field: 'height', error: 'size' })
    },
  )
})
