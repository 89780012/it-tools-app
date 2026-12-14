import { describe, expect, it } from 'vitest'
import { calculateRC, type RCInput } from '../rc-time-constant-calculator'

const input: RCInput = {
  resistance: { value: '10', unit: 'kΩ' }, capacitance: { value: '100', unit: 'µF' },
  initial: '0', final: '5', elapsed: { value: '1000', unit: 'ms' },
}
function report(changes: Partial<RCInput> = {}) {
  const result = calculateRC({ ...input, ...changes })
  if (!result.ok) throw new Error(`Invalid field ${result.field}`)
  return result.report
}

describe('calculateRC', () => {
  it('converts units, calculates a charging transient and exports six independent samples', () => {
    const result = report()
    expect(result).toMatchObject({ resistanceOhms: 10000, initialVolts: 0, finalVolts: 5, timeSeconds: 1 })
    expect(result.capacitanceFarads).toBeCloseTo(0.0001, 12)
    expect(result.tauSeconds).toBeCloseTo(1, 12)
    expect(result.fiveTauSeconds).toBeCloseTo(5, 12)
    expect(result.voltageVolts).toBeCloseTo(5 * (1 - Math.exp(-1)), 12)
    expect(result.currentAmps).toBeCloseTo(0.0005 * Math.exp(-1), 12)
    expect(result.energyJoules).toBeCloseTo(0.00005 * result.voltageVolts ** 2, 15)
    expect(result.chargeCoulombs).toBeCloseTo(0.0001 * result.voltageVolts, 15)
    expect(result.samples).toHaveLength(6)
    expect(result.samples[0]).toEqual({ timeSeconds: 0, voltageVolts: 0, currentAmps: 0.0005 })
    expect(result.samples[5].voltageVolts).toBeCloseTo(5 * (1 - Math.exp(-5)), 12)
    expect(report({ elapsed: { value: '99', unit: 'min' } }).samples).toEqual(result.samples)
  })

  it('discharges toward zero with a negative current and decaying stored energy', () => {
    const result = report({ initial: '5', final: '0' })
    expect(result.voltageVolts).toBeCloseTo(5 * Math.exp(-1), 12)
    expect(result.currentAmps).toBeCloseTo(-0.0005 * Math.exp(-1), 12)
    expect(result.energyJoules).toBeCloseTo(0.00125 * Math.exp(-2), 15)
  })

  it('approaches a nonzero lower source and preserves the initial condition at zero time', () => {
    expect(report({ initial: '9', final: '3' }).voltageVolts).toBeCloseTo(3 + 6 * Math.exp(-1), 12)
    expect(report({ initial: '9', final: '3', elapsed: { value: '0', unit: 's' } }))
      .toMatchObject({ voltageVolts: 9, currentAmps: -0.0006, timeSeconds: 0 })
  })

  it('keeps equal and zero voltages at equilibrium with zero current', () => {
    expect(report({ initial: '5', final: '5' }).voltageVolts).toBeCloseTo(5, 12)
    expect(report({ initial: '5', final: '5' }).currentAmps).toBe(0)
    expect(report({ initial: '0', final: '0' })).toMatchObject({ voltageVolts: 0, currentAmps: 0, energyJoules: 0 })
  })

  it('normalizes localized decimal digits and separators', () => {
    const result = report({
      resistance: { value: '٠٫٠١', unit: 'MΩ' }, capacitance: { value: '１００．０', unit: 'µF' },
      initial: '०', final: '५,०', elapsed: { value: '۱', unit: 's' },
    })
    expect(result.voltageVolts).toBeCloseTo(report().voltageVolts, 12)
  })

  it('supports minimum RC and a fully settled transient without nonfinite values or negative zero', () => {
    const result = report({
      resistance: { value: '.001', unit: 'Ω' }, capacitance: { value: '1', unit: 'pF' },
      initial: '1000000', final: '0', elapsed: { value: '1000000000', unit: 's' },
    })
    expect(result.tauSeconds).toBeCloseTo(1e-15, 28)
    expect(result).toMatchObject({ timeSeconds: 1e9, voltageVolts: 0, currentAmps: 0, energyJoules: 0 })
    expect(Object.is(result.currentAmps, -0)).toBe(false)
    expect(JSON.stringify(result)).not.toMatch(/null|NaN|Infinity/)
  })

  it('preserves tiny early charging voltages with the largest supported RC', () => {
    const result = report({
      resistance: { value: '1000000', unit: 'MΩ' }, capacitance: { value: '1000', unit: 'F' },
      elapsed: { value: '1', unit: 'µs' },
    })
    expect(result.tauSeconds).toBe(1e15)
    expect(result.voltageVolts).toBeGreaterThan(0)
    expect(result.voltageVolts).toBeCloseTo(5e-21, 34)
    expect(result.samples[5].timeSeconds).toBe(5e15)
  })

  it.each(['', '-1', '1e3', 'NaN', 'Infinity', '1,000.5', '1 000', '12 V', '0'.repeat(33)])(
    'rejects malformed voltage %j', value => {
      expect(calculateRC({ ...input, initial: value })).toEqual({ ok: false, field: 'initial' })
    },
  )

  it.each([
    ['resistance', { value: '0', unit: 'Ω' }],
    ['resistance', { value: '0.0009', unit: 'Ω' }],
    ['resistance', { value: '1000001', unit: 'MΩ' }],
    ['capacitance', { value: '', unit: 'µF' }],
    ['capacitance', { value: '0.9', unit: 'pF' }],
    ['capacitance', { value: '1001', unit: 'F' }],
    ['elapsed', { value: '-1', unit: 's' }],
    ['elapsed', { value: '1000000001', unit: 's' }],
    ['elapsed', { value: '16666667', unit: 'min' }],
    ['initial', '1000000.1'],
    ['final', '-5'],
  ] as const)('identifies invalid %s input %j', (field, value) => {
    expect(calculateRC({ ...input, [field]: value })).toEqual({ ok: false, field })
  })
})
