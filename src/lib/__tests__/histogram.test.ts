import { describe, expect, it } from 'vitest'
import { histogramCsv, histogramExample, histogramLimits, makeHistogram } from '../histogram'

const automatic = { mode: 'auto' } as const
const fixed = { mode: 'fixed', start: '-.2', width: '.1', count: '5' } as const

function report(source: string, options: Parameters<typeof makeHistogram>[1] = automatic) {
  const result = makeHistogram(source, options)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('makeHistogram', () => {
  it('groups the example into equal-width bins beginning at its minimum', () => {
    expect(report(histogramExample)).toEqual({
      samples: 16, below: 0, above: 0,
      bins: [
        { lower: '12', upper: '20', upperInclusive: false, count: 4 },
        { lower: '20', upper: '28', upperInclusive: false, count: 6 },
        { lower: '28', upper: '36', upperInclusive: false, count: 4 },
        { lower: '36', upper: '44', upperInclusive: true, count: 2 },
      ],
    })
  })

  it('assigns exact decimal edges, preserves empty bins and exports both out-of-range counts', () => {
    const output = report('−٠.٢; -0.200001\r\n−０.１ 0.1, 0.3, .300001', fixed)
    expect(output).toEqual({
      samples: 6, below: 1, above: 1,
      bins: [
        { lower: '-0.2', upper: '-0.1', upperInclusive: false, count: 1 },
        { lower: '-0.1', upper: '0', upperInclusive: false, count: 1 },
        { lower: '0', upper: '0.1', upperInclusive: false, count: 0 },
        { lower: '0.1', upper: '0.2', upperInclusive: false, count: 1 },
        { lower: '0.2', upper: '0.3', upperInclusive: true, count: 1 },
      ],
    })
    expect(histogramCsv(output)).toBe([
      'type,lower,upper,lower_inclusive,upper_inclusive,count',
      'below,,-0.2,,false,1', 'bin,-0.2,-0.1,true,false,1', 'bin,-0.1,0,true,false,1',
      'bin,0,0.1,true,false,0', 'bin,0.1,0.2,true,false,1', 'bin,0.2,0.3,true,true,1',
      'above,0.3,,false,,1', '',
    ].join('\r\n'))
  })

  it('rounds the automatic width up in scaled units and handles identical data', () => {
    expect(report('0.000000 0.000001 0.000002 0.000003').bins).toEqual([
      { lower: '0', upper: '0.000002', upperInclusive: false, count: 2 },
      { lower: '0.000002', upper: '0.000004', upperInclusive: true, count: 2 },
    ])
    expect(report('0.000001 0.000002 0.000002 0.000001').bins).toEqual([
      { lower: '0.000001', upper: '0.000002', upperInclusive: true, count: 4 },
    ])
    expect(report('1000000000 1000000000').bins).toEqual([
      { lower: '1000000000', upper: '1000000000.000001', upperInclusive: true, count: 2 },
    ])
  })

  it('keeps all values when the fixed range excludes every sample and supports wide bin edges', () => {
    expect(report('-1000000000 -.2 -0.0', { ...fixed, start: '1', width: '1000000000', count: '५०' }))
      .toMatchObject({ samples: 3, below: 3, above: 0 })
    const output = report('0', { ...fixed, start: '1', width: '1000000000', count: '50' })
    expect(output.bins).toHaveLength(50)
    expect(output.bins.at(-1)).toEqual({ lower: '49000000001', upper: '50000000001', upperInclusive: true, count: 0 })
  })

  it('identifies malformed values and invalid fixed-bin fields', () => {
    expect(makeHistogram(' ,; ', automatic)).toEqual({ ok: false, field: 'source', error: 'empty' })
    for (const invalid of ['NaN', 'Infinity', '1e2', '0x10', '+.', '1.0000001', '1000000000.000001', '-1000000001']) {
      expect(makeHistogram(`1;\n${invalid}`, automatic)).toEqual({ ok: false, field: 'source', error: 'sample', index: 2 })
    }
    for (const [field, invalid] of [
      ['start', ''], ['start', '-1000000000.1'], ['width', '0'], ['width', '-1'], ['width', '0.0000001'],
      ['count', '0'], ['count', '51'], ['count', '2.0'],
    ] as const) {
      expect(makeHistogram('0', { ...fixed, [field]: invalid })).toEqual({ ok: false, field, error: field })
    }
  })

  it('caps automatic bins and includes the text and sample limits', () => {
    const { characters, samples, bins } = histogramLimits
    const source = '0 '.repeat(samples - 1) + '50'
    const output = report(source.padEnd(characters))
    expect(output.samples).toBe(samples)
    expect(output.bins).toHaveLength(bins)
    expect(output.bins[0].count).toBe(samples - 1)
    expect(output.bins.at(-1)?.count).toBe(1)
    expect(makeHistogram(source.padEnd(characters + 1), automatic)).toMatchObject({ error: 'textLimit' })
    expect(makeHistogram(`${source} 51`, automatic)).toMatchObject({ error: 'sampleLimit' })
  })
})
