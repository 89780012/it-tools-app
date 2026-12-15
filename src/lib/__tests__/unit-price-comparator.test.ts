import { describe, expect, it } from 'vitest'
import { compareUnitPrices, type UnitPriceOffer } from '../unit-price-comparator'

function offer(price: string, quantity = '1', unit: UnitPriceOffer['unit'] = 'g', packs = '1'): UnitPriceOffer {
  return { price, quantity, unit, packs }
}

describe('compareUnitPrices', () => {
  it('compares the total price of single packs and multipacks across weight units', () => {
    expect(compareUnitPrices('per100g', [
      offer('3.60', '500'), offer('6,20', '.5', 'kg', '2'), offer('5.90', '32', 'oz'),
    ])).toEqual({
      ok: true,
      report: {
        basis: 'per100g',
        lowestOffers: [2],
        offers: [
          { offer: 2, price: '6.2', quantityPerPack: '0.5', unit: 'kg', packs: 2, unitPrice: '0.62', belowDisplayPrecision: false },
          { offer: 3, price: '5.9', quantityPerPack: '32', unit: 'oz', packs: 1, unitPrice: '0.650364', belowDisplayPrecision: false },
          { offer: 1, price: '3.6', quantityPerPack: '500', unit: 'g', packs: 1, unitPrice: '0.72', belowDisplayPrecision: false },
        ],
      },
    })
  })

  it('preserves exact ties between US customary units and original order for equal offers', () => {
    expect(compareUnitPrices('perL', [
      offer('4', '128', 'flOzUS'), offer('4', '1', 'galUS'), offer('5', '1', 'L'),
    ])).toMatchObject({ ok: true, report: { lowestOffers: [1, 2], offers: [
      { offer: 1, unitPrice: '1.056688' }, { offer: 2, unitPrice: '1.056688' }, { offer: 3, unitPrice: '5' },
    ] } })
    expect(compareUnitPrices('perKg', [
      offer('4', '16', 'oz'), offer('4', '1', 'lb'),
    ])).toMatchObject({ ok: true, report: { lowestOffers: [1, 2] } })
  })

  it('ranks exact ratios even when displayed unit prices are equal', () => {
    expect(compareUnitPrices('perL', [offer('1', '3', 'L'), offer('2', '6.000001', 'L')]))
      .toMatchObject({ ok: true, report: { lowestOffers: [2], offers: [
        { offer: 2, unitPrice: '0.333333' }, { offer: 1, unitPrice: '0.333333' },
      ] } })
  })

  it('handles zero price, rounds half up and flags positive prices that round to zero', () => {
    expect(compareUnitPrices('perItem', [
      offer('0.000001', '3', 'item'), offer('0', '1', 'item'), offer('0.000001', '2', 'item'),
    ])).toMatchObject({ ok: true, report: { lowestOffers: [2], offers: [
      { offer: 2, unitPrice: '0', belowDisplayPrecision: false },
      { offer: 1, unitPrice: '0', belowDisplayPrecision: true },
      { offer: 3, unitPrice: '0.000001', belowDisplayPrecision: false },
    ] } })
  })

  it('normalizes Arabic, Persian, Devanagari and full-width numerals', () => {
    expect(compareUnitPrices('per100mL', [
      offer(' ٣٫٥٠ ', '１２５', 'mL', '۴'), offer('३,५०', '０．５', 'L'),
    ])).toMatchObject({ ok: true, report: { lowestOffers: [1, 2], offers: [
      { price: '3.5', quantityPerPack: '125', packs: 4, unitPrice: '0.7' },
      { price: '3.5', quantityPerPack: '0.5', packs: 1, unitPrice: '0.7' },
    ] } })
  })

  it('retains the largest accepted price and handles eight offers and 9,999 packs', () => {
    expect(compareUnitPrices('perL', [
      offer('999999999.999999', '0.000001', 'mL'),
      ...Array.from({ length: 7 }, () => offer('1', '1', 'mL', '9999')),
    ])).toMatchObject({ ok: true, report: {
      lowestOffers: [2, 3, 4, 5, 6, 7, 8],
      offers: [
        ...Array.from({ length: 7 }, (_, index) => ({ offer: index + 2, packs: 9999, unitPrice: '0.10001' })),
        { offer: 1, price: '999999999.999999', unitPrice: '999999999999999000' },
      ],
    } })
  })

  it.each([0, 1, 9])(
    'rejects a list of %i offers',
    (count) => {
      expect(compareUnitPrices('per100g', Array.from({ length: count }, () => offer('1'))))
        .toEqual({ ok: false, error: 'offerCount' })
    },
  )

  it.each([
    ['', 'price'], ['-1', 'price'], ['€4', 'price'], ['1,000.00', 'price'],
    ['1234567890', 'price'], ['1e2', 'price'], ['0.0000001', 'price'],
  ] as const)('rejects invalid price %j and identifies the offer', (price, error) => {
    expect(compareUnitPrices('per100g', [offer('1'), offer(price)])).toEqual({ ok: false, error, index: 1 })
  })

  it.each([
    ['per100g', offer('2', '0'), 'quantity'],
    ['per100g', offer('2', '1', 'L'), 'unit'],
    ['perItem', offer('2', '1.5', 'item'), 'quantity'],
    ['perItem', offer('2', '1000000000', 'item'), 'quantity'],
    ['per100g', offer('2', '1', 'g', ''), 'packs'],
    ['per100g', offer('2', '1', 'g', '0'), 'packs'],
    ['per100g', offer('2', '1', 'g', '2.5'), 'packs'],
    ['per100g', offer('2', '1', 'g', '10000'), 'packs'],
  ] as const)('rejects invalid packaging for %s (%j)', (basis, invalid, error) => {
    expect(compareUnitPrices(basis, [offer('1', '1', basis === 'perItem' ? 'item' : 'g'), invalid]))
      .toEqual({ ok: false, error, index: 1 })
  })
})
