const digitColors = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'gray', 'white']
const multiplierColors = ['silver', 'gold', ...digitColors]
// Tolerance is stored in hundredths of a percentage point.
const tolerances = { brown: 100, red: 200, green: 50, blue: 25, violet: 10, gray: 5, gold: 500, silver: 1000 }
const temperatureCoefficients = { black: 250, brown: 100, red: 50, orange: 15, yellow: 25, green: 20, blue: 10, violet: 5, gray: 1 }

export const bandCounts = [4, 5, 6] as const
export type BandCount = typeof bandCounts[number]
export const bandRoles = {
  4: ['first', 'second', 'multiplier', 'tolerance'],
  5: ['first', 'second', 'third', 'multiplier', 'tolerance'],
  6: ['first', 'second', 'third', 'multiplier', 'tolerance', 'temperature'],
} as const

export const bandColors = {
  first: digitColors.slice(1),
  second: digitColors,
  third: digitColors,
  multiplier: multiplierColors,
  tolerance: Object.keys(tolerances),
  temperature: Object.keys(temperatureCoefficients),
}

export type BandRole = keyof typeof bandColors
export type BandSelection = Partial<Record<BandRole, string>>

export function decodeResistorBands(count: BandCount, colors: BandSelection) {
  const roles = bandRoles[count]
  const invalid = roles.find(role => !bandColors[role].includes(colors[role] ?? ''))
  if (invalid) return { ok: false, field: invalid } as const

  const firstTwoDigits = digitColors.indexOf(colors.first!) * 10 + digitColors.indexOf(colors.second!)
  const significantDigits = count === 4 ? firstTwoDigits : firstTwoDigits * 10 + digitColors.indexOf(colors.third!)
  const exponent = multiplierColors.indexOf(colors.multiplier!) - 2
  const tolerance = tolerances[colors.tolerance as keyof typeof tolerances]
  const temperatureCoefficientPpmPerC = count === 6
    ? temperatureCoefficients[colors.temperature as keyof typeof temperatureCoefficients]
    : null
  return {
    ok: true,
    report: {
      bandCount: count,
      bands: roles.map(role => colors[role]!),
      nominalOhms: Number(`${significantDigits}e${exponent}`),
      tolerancePercent: tolerance / 100,
      minimumOhms: Number(`${significantDigits * (10_000 - tolerance)}e${exponent - 4}`),
      maximumOhms: Number(`${significantDigits * (10_000 + tolerance)}e${exponent - 4}`),
      temperatureCoefficientPpmPerC,
    },
  } as const
}
