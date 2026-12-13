import { describe, expect, it } from 'vitest'
import { calculateVoltageDivider, type VoltageDividerInput } from '../voltage-divider-calculator'

const input: VoltageDividerInput = {
  supply: '12',
  upper: { value: '0.01', unit: 'MΩ' },
  lower: { value: '10000', unit: 'Ω' },
  load: { value: '10', unit: 'kΩ' },
}

function report(changes: Partial<VoltageDividerInput> = {}) {
  const result = calculateVoltageDivider({ ...input, ...changes })
  if (!result.ok) throw new Error(`Invalid field: ${result.field}`)
  return result.report
}

describe('calculateVoltageDivider', () => {
  it('normalizes mixed units and accounts for load current and dissipation', () => {
    const result = report()
    expect(result).toMatchObject({
      supplyVolts: 12, upperOhms: 10_000, lowerOhms: 10_000, loadOhms: 10_000,
      outputVolts: 4, unloadedVolts: 6, voltageDrop: 2, supplyAmps: 0.0008, loadAmps: 0.0004,
    })
    expect(result.upperWatts).toBeCloseTo(0.0064, 12)
    expect(result.lowerWatts).toBeCloseTo(0.0016, 12)
    expect(result.loadWatts).toBeCloseTo(0.0016, 12)
    expect(result.upperWatts + result.lowerWatts + result.loadWatts!).toBeCloseTo(
      result.supplyVolts * result.supplyAmps, 12,
    )
  })

  it('reports absent load quantities as null and the open-circuit voltage as the output', () => {
    const result = report({ load: { value: ' ', unit: 'MΩ' } })
    expect(result).toMatchObject({
      outputVolts: 6, unloadedVolts: 6, voltageDrop: 0, supplyAmps: 0.0006,
      loadOhms: null, loadAmps: null, loadWatts: null,
    })
  })

  it('accepts localized decimals and digits', () => {
    const result = report({
      supply: ' ١٢٫٥ ',
      upper: { value: '０．０１', unit: 'MΩ' },
      lower: { value: '१०,५', unit: 'kΩ' },
    })
    expect(result).toMatchObject({ supplyVolts: 12.5, upperOhms: 10_000, lowerOhms: 10_500 })
  })

  it('produces zero voltage, current and power at zero supply', () => {
    expect(report({ supply: '0' })).toMatchObject({
      outputVolts: 0, unloadedVolts: 0, voltageDrop: 0, supplyAmps: 0,
      loadAmps: 0, upperWatts: 0, lowerWatts: 0, loadWatts: 0,
    })
  })

  it('handles both unit-converted limits and preserves a very small positive drop', () => {
    const result = report({
      supply: '1000000', upper: { value: '.001', unit: 'Ω' },
      lower: { value: '1000000', unit: 'MΩ' }, load: { value: '1000000', unit: 'MΩ' },
    })
    expect(result).toMatchObject({ supplyVolts: 1e6, upperOhms: 0.001, lowerOhms: 1e12, loadOhms: 1e12 })
    expect(result.outputVolts).toBeCloseTo(1e6, 5)
    expect(result.voltageDrop).toBeCloseTo(1e-9, 18)
    expect(result.supplyAmps).toBeCloseTo(2e-6, 15)
  })

  it.each(['', '-1', '1000000.1', '1e2', 'NaN', '12 V', '1,000.5', '1 000', '0'.repeat(33)])(
    'rejects malformed or out-of-range supply %j', supply => {
      expect(calculateVoltageDivider({ ...input, supply })).toEqual({ ok: false, field: 'supply' })
    },
  )

  it.each([
    ['upper', { value: '0', unit: 'Ω' }],
    ['upper', { value: '0.0000009', unit: 'kΩ' }],
    ['lower', { value: '', unit: 'Ω' }],
    ['lower', { value: '1000001', unit: 'MΩ' }],
    ['load', { value: '0', unit: 'kΩ' }],
    ['load', { value: '∞', unit: 'MΩ' }],
  ] as const)('reports the correct field for invalid %s resistance %j', (field, resistance) => {
    expect(calculateVoltageDivider({ ...input, [field]: resistance })).toEqual({ ok: false, field })
  })
})
