import { describe, expect, it } from 'vitest'
import { calculateBandwidthDelayProduct, type BdpInput } from '../bandwidth-delay-product'

const sample: BdpInput = { rate: '100', rateUnit: 'Mbps', rtt: '80', window: '256', windowUnit: 'KiB' }
const calculate = (changes: Partial<BdpInput> = {}) => calculateBandwidthDelayProduct({ ...sample, ...changes })

describe('calculateBandwidthDelayProduct', () => {
  it('derives the BDP and throughput below the rate for a smaller binary window', () => {
    const result = calculate()
    expect(result).toMatchObject({ ok: true, inFlightBytes: 1_000_000, minimumWindow: 1_000_000n })
    if (!result.ok) throw Error('Expected a report')
    expect(result.comparison?.throughputMbps).toBeCloseTo(26.2144, 8)
    expect(result.comparison?.utilization).toBeCloseTo(0.262144, 8)
  })

  it('uses the bottleneck rate with an equal or larger window and converts Gbps and MiB', () => {
    expect(calculate({ rate: '0.125', rateUnit: 'Gbps', rtt: '64', window: '1', windowUnit: 'MiB' }))
      .toEqual({ ok: true, inFlightBytes: 1_000_000, minimumWindow: 1_000_000n,
        comparison: { throughputMbps: 125, utilization: 1 } })
    expect(calculate({ window: '1000000', windowUnit: 'B' })).toMatchObject({ comparison: { utilization: 1 } })
  })

  it('accepts localized digits and decimal separators and omits a blank window comparison', () => {
    expect(calculate({ rate: ' ٠٫١٢٥ ', rateUnit: 'Gbps', rtt: '६४,०', window: ' ' }))
      .toEqual({ ok: true, inFlightBytes: 1_000_000, minimumWindow: 1_000_000n })
  })

  it('rounds an exact fractional bandwidth-delay product up without rounding an integer up', () => {
    expect(calculate({ rate: '0.008', rtt: '1.000001', window: '' })).toMatchObject({ minimumWindow: 2n })
    expect(calculate({ rate: '0.008', rtt: '1', window: '' })).toMatchObject({ minimumWindow: 1n })
    expect(calculate({ rate: '0.000001', rtt: '0.000001', window: '' })).toMatchObject({ minimumWindow: 1n })
    expect(calculate({ rate: '1000000', rateUnit: 'Gbps', rtt: '999999.999999', window: '' }))
      .toMatchObject({ minimumWindow: 124_999_999_999_875_000n })
  })

  it.each([
    [{ rate: '' }, 'rate', 'required'],
    [{ rtt: '   ' }, 'rtt', 'required'],
    [{ rate: '1e3' }, 'rate', 'decimal'],
    [{ rate: '0.0000001' }, 'rate', 'decimal'],
    [{ rate: '-0.5' }, 'rate', 'range'],
    [{ rate: '9'.repeat(65) }, 'rate', 'decimal'],
    [{ rtt: '1,234.5' }, 'rtt', 'decimal'],
    [{ rtt: '0' }, 'rtt', 'range'],
    [{ rate: '1000000.000001' }, 'rate', 'range'],
    [{ window: '1.5' }, 'window', 'integer'],
    [{ window: '0' }, 'window', 'range'],
    [{ window: '-1' }, 'window', 'range'],
    [{ window: '1000000001' }, 'window', 'range'],
  ] as const)('reports the field and reason for invalid input %j', (input, field, code) => {
    expect(calculate(input)).toEqual({ ok: false, field, code })
  })
})
