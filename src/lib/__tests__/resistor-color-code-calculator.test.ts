import { describe, expect, it } from 'vitest'
import { decodeResistorBands } from '../resistor-color-code-calculator'

const four = { first: 'yellow', second: 'violet', multiplier: 'red', tolerance: 'gold' }

describe('resistor color bands', () => {
  it('decodes two significant digits and the gold tolerance for four bands', () => {
    expect(decodeResistorBands(4, { ...four, third: 'white', temperature: 'red' })).toEqual({
      ok: true,
      report: {
        bandCount: 4, bands: ['yellow', 'violet', 'red', 'gold'], nominalOhms: 4700,
        tolerancePercent: 5, minimumOhms: 4465, maximumOhms: 4935, temperatureCoefficientPpmPerC: null,
      },
    })
  })

  it('keeps sub-ohm results and narrow tolerance bounds precise', () => {
    const colors = { first: 'brown', second: 'black', third: 'black', multiplier: 'silver', tolerance: 'gray' }
    expect(decodeResistorBands(5, colors)).toMatchObject({
      ok: true,
      report: { nominalOhms: 1, tolerancePercent: 0.05, minimumOhms: 0.9995, maximumOhms: 1.0005 },
    })
    expect(decodeResistorBands(4, { ...colors, second: 'brown' })).toMatchObject({
      report: { nominalOhms: 0.11, minimumOhms: 0.109945, maximumOhms: 0.110055 },
    })
  })

  it('decodes the largest multiplier and a sixth-band temperature coefficient', () => {
    expect(decodeResistorBands(6, {
      first: 'white', second: 'white', third: 'white', multiplier: 'white', tolerance: 'silver', temperature: 'gray',
    })).toMatchObject({
      ok: true,
      report: { nominalOhms: 999_000_000_000, maximumOhms: 1_098_900_000_000, temperatureCoefficientPpmPerC: 1 },
    })
  })

  it.each([
    [4, { ...four, first: 'black' }, 'first'],
    [4, { ...four, second: 'silver' }, 'second'],
    [5, four, 'third'],
    [4, { ...four, multiplier: 'pink' }, 'multiplier'],
    [4, { ...four, tolerance: 'yellow' }, 'tolerance'],
    [6, { ...four, third: 'black', temperature: 'gold' }, 'temperature'],
  ] as const)('rejects invalid selections for %i bands', (count, colors, field) => {
    expect(decodeResistorBands(count, colors)).toEqual({ ok: false, field })
  })
})
