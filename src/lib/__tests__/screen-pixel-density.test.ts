import { describe, expect, it } from 'vitest'
import { calculateScreenDensity, type ScreenInput } from '../screen-pixel-density'

const example = { width: '2560', height: '1440', diagonal: '27' }

describe('calculateScreenDensity', () => {
  it('derives density, center-to-center pixel pitch and active dimensions', () => {
    const result = calculateScreenDensity(example)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected calculated metrics')
    expect(result.metrics.density).toBeCloseTo(108.785539, 6)
    expect(result.metrics.pitch).toBeCloseTo(0.233486915, 9)
    expect(result.metrics.activeWidth).toBeCloseTo(59.772650, 6)
    expect(result.metrics.activeHeight).toBeCloseTo(33.622116, 6)
    expect(Math.hypot(result.metrics.activeWidth, result.metrics.activeHeight)).toBeCloseTo(68.58, 12)
  })

  it.each(['5.5', ' 5,500 ', '٥٫٥', '۵٫۵', '५.५'])('accepts a localized diagonal of %s', diagonal => {
    const result = calculateScreenDensity({ width: '٣', height: '४', diagonal })
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected calculated metrics')
    expect(result.metrics).toMatchObject({ width: 3, height: 4, diagonal: 5.5 })
    expect(result.metrics.pitch).toBeCloseTo(27.94, 9)
  })

  it.each([
    ['width', ''], ['width', '0'], ['width', '-32'], ['width', '100001'], ['width', '2,560'], ['width', '0x10'],
    ['height', '1e3'], ['height', '1440.0'], ['height', '1440px'], ['height', '1 440'],
    ['diagonal', ''], ['diagonal', '0.099'], ['diagonal', '1000.001'], ['diagonal', '27.0001'],
    ['diagonal', '2,7.5'], ['diagonal', '27,'], ['diagonal', 'Infinity'], ['diagonal', '27 in'],
  ] satisfies [keyof ScreenInput, string][])('reports %s for invalid value %j', (field, value) => {
    expect(calculateScreenDensity({ ...example, [field]: value })).toEqual({ ok: false, field })
  })

  it.each(['.1', '1000'])('keeps values finite and positive for extreme display geometry at %s inches', diagonal => {
    const result = calculateScreenDensity({ width: '1', height: '100000', diagonal })
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected calculated metrics')
    for (const value of Object.values(result.metrics)) {
      expect(Number.isFinite(value)).toBe(true)
      expect(value).toBeGreaterThan(0)
    }
    expect(result.metrics.activeHeight / result.metrics.activeWidth).toBeCloseTo(100000, 8)
  })

  it('reports the first invalid field in form order', () => {
    expect(calculateScreenDensity({ width: '4', height: '', diagonal: '' })).toEqual({ ok: false, field: 'height' })
  })
})
