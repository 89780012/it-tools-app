import { normalizeDecimalDigits } from './decimal-digits'

const ohmsPerUnit = { 'Ω': 1, 'kΩ': 1_000, 'MΩ': 1_000_000 } as const
export type ResistanceUnit = keyof typeof ohmsPerUnit
export const RESISTANCE_UNITS = Object.keys(ohmsPerUnit) as ResistanceUnit[]

type Resistance = { value: string; unit: ResistanceUnit }
export type VoltageDividerInput = {
  supply: string
  upper: Resistance
  lower: Resistance
  load: Resistance
}

type Report = {
  supplyVolts: number
  upperOhms: number
  lowerOhms: number
  loadOhms: number | null
  outputVolts: number
  unloadedVolts: number
  voltageDrop: number
  supplyAmps: number
  loadAmps: number | null
  upperWatts: number
  lowerWatts: number
  loadWatts: number | null
}

export type VoltageDividerResult =
  | { ok: true; report: Report }
  | { ok: false; field: keyof VoltageDividerInput }

function decimal(input: string): number {
  if (input.length > 32) return NaN
  const text = normalizeDecimalDigits(input.trim()).replace(/[,٫．]/g, '.')
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : NaN
}

function resistanceInOhms(input: Resistance): number | undefined {
  const ohms = decimal(input.value) * ohmsPerUnit[input.unit]
  if (ohms >= 0.001 && ohms <= 1e12) return ohms
}

export function calculateVoltageDivider(input: VoltageDividerInput): VoltageDividerResult {
  const supplyVolts = decimal(input.supply)
  if (!(supplyVolts >= 0 && supplyVolts <= 1e6)) return { ok: false, field: 'supply' }

  const upperOhms = resistanceInOhms(input.upper)
  if (upperOhms === undefined) return { ok: false, field: 'upper' }
  const lowerOhms = resistanceInOhms(input.lower)
  if (lowerOhms === undefined) return { ok: false, field: 'lower' }

  const loadOhms = /^\s*$/.test(input.load.value) ? null : resistanceInOhms(input.load)
  if (loadOhms === undefined) return { ok: false, field: 'load' }

  const seriesOhms = upperOhms + lowerOhms
  const unloadedVolts = supplyVolts * (lowerOhms / seriesOhms)
  const outputOhms = (upperOhms / seriesOhms) * lowerOhms
  const outputVolts = loadOhms === null
    ? unloadedVolts
    : unloadedVolts * (loadOhms / (outputOhms + loadOhms))
  // Use the output resistance directly so a light load's drop survives rounding.
  const voltageDrop = loadOhms === null
    ? 0
    : unloadedVolts * (outputOhms / (outputOhms + loadOhms))
  const lowerAmps = outputVolts / lowerOhms
  const loadAmps = loadOhms === null ? null : outputVolts / loadOhms
  const supplyAmps = lowerAmps + (loadAmps ?? 0)

  return {
    ok: true,
    report: {
      supplyVolts, upperOhms, lowerOhms, loadOhms,
      outputVolts, unloadedVolts, voltageDrop, supplyAmps, loadAmps,
      upperWatts: supplyAmps ** 2 * upperOhms,
      lowerWatts: outputVolts * lowerAmps,
      loadWatts: loadAmps === null ? null : outputVolts * loadAmps,
    },
  }
}
