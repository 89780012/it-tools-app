const massUnits = ['g', 'kg', 'oz', 'lb'] as const
const volumeUnits = ['mL', 'L', 'flOzUS', 'galUS'] as const
const countUnits = ['item'] as const
type Unit = typeof massUnits[number] | typeof volumeUnits[number] | typeof countUnits[number]

export const unitPriceBases = {
  per100g: { units: massUnits, amount: 100n, unit: 'g' },
  perKg: { units: massUnits, amount: 1n, unit: 'kg' },
  per100mL: { units: volumeUnits, amount: 100n, unit: 'mL' },
  perL: { units: volumeUnits, amount: 1n, unit: 'L' },
  perItem: { units: countUnits, amount: 1n, unit: 'item' },
} as const
export type UnitPriceBasis = keyof typeof unitPriceBases
export type UnitPriceOffer = { price: string; quantity: string; unit: Unit; packs: string }
export type UnitPriceField = 'price' | 'quantity' | 'packs' | 'unit'
export const maxUnitPriceOffers = 8
type RankedOffer = {
  offer: number
  price: string
  quantityPerPack: string
  unit: Unit
  packs: number
  numerator: bigint
  denominator: bigint
}

const decimalPlaces = 6
const decimalScale = 10n ** BigInt(decimalPlaces)
// Exact conversions in 10^-10 grams, millilitres or items, respectively.
const unitFactors: Record<Unit, bigint> = {
  g: 10_000_000_000n,
  kg: 10_000_000_000_000n,
  oz: 283_495_231_250n,
  lb: 4_535_923_700_000n,
  mL: 10_000_000_000n,
  L: 10_000_000_000_000n,
  flOzUS: 295_735_295_625n,
  galUS: 37_854_117_840_000n,
  item: 10_000_000_000n,
}

function digits(source: string) {
  const nativeDigits = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९０１２３４５６７８９'
  return source.replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(nativeDigits.indexOf(digit) % 10))
}

function parseDecimal(source: string) {
  const trimmed = source.trim()
  if (trimmed.length > 16) return undefined
  const value = digits(trimmed).replace(/[,٫．，]/g, '.')
  if (!/^(?:\d{0,9}\.\d{1,6}|\d{1,9})$/.test(value)) return undefined
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole || '0') * decimalScale + BigInt(fraction.padEnd(decimalPlaces, '0'))
}

function formatDecimal(value: bigint) {
  const whole = value / decimalScale
  const fraction = (value % decimalScale).toString().padStart(decimalPlaces, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

function invalidOffer(index: number, field: UnitPriceField) {
  return { ok: false, error: field, index } as const
}

export function compareUnitPrices(basis: UnitPriceBasis, offers: readonly UnitPriceOffer[]) {
  if (offers.length < 2 || offers.length > maxUnitPriceOffers) return { ok: false, error: 'offerCount' } as const

  const { units, amount, unit } = unitPriceBases[basis]
  const acceptedUnits: readonly Unit[] = units
  const ranked: RankedOffer[] = []
  for (const [index, offer] of offers.entries()) {
    const price = parseDecimal(offer.price)
    if (price === undefined) return invalidOffer(index, 'price')
    if (!acceptedUnits.includes(offer.unit)) return invalidOffer(index, 'unit')
    const quantity = parseDecimal(offer.quantity)
    if (!quantity || (unit === 'item' && !/^\d{1,9}$/.test(digits(offer.quantity.trim())))) {
      return invalidOffer(index, 'quantity')
    }
    const packText = offer.packs.trim()
    const normalizedPacks = packText.length <= 4 ? digits(packText) : ''
    const packs = Number(normalizedPacks)
    if (!/^\d{1,4}$/.test(normalizedPacks) || packs === 0) {
      return invalidOffer(index, 'packs')
    }
    ranked.push({
      offer: index + 1,
      price: formatDecimal(price),
      quantityPerPack: formatDecimal(quantity),
      unit: offer.unit,
      packs,
      numerator: price * amount * unitFactors[unit],
      denominator: quantity * unitFactors[offer.unit] * BigInt(packs),
    })
  }

  function compare(left: RankedOffer, right: RankedOffer) {
    const difference = left.numerator * right.denominator - right.numerator * left.denominator
    if (difference === 0n) return 0
    return difference < 0n ? -1 : 1
  }

  ranked.sort(compare)
  const lowestOffers = ranked.filter(row => compare(row, ranked[0]) === 0).map(row => row.offer)
  const rows = ranked.map(({ numerator, denominator, ...row }) => {
    const rounded = (numerator * decimalScale + denominator / 2n) / denominator
    return { ...row, unitPrice: formatDecimal(rounded), belowDisplayPrecision: numerator > 0n && rounded === 0n }
  })
  return { ok: true, report: { basis, lowestOffers, offers: rows } } as const
}
