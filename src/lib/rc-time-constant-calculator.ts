import { normalizeDecimalDigits } from './decimal-digits'

export const RC_UNITS = {
  resistance: { 'Ω': 1, 'kΩ': 1e3, 'MΩ': 1e6 },
  capacitance: { pF: 1e-12, nF: 1e-9, 'µF': 1e-6, mF: 1e-3, F: 1 },
  elapsed: { 'µs': 1e-6, ms: 1e-3, s: 1, min: 60 },
} as const

export type RCInput = {
  resistance: { value: string; unit: keyof typeof RC_UNITS.resistance }
  capacitance: { value: string; unit: keyof typeof RC_UNITS.capacitance }
  elapsed: { value: string; unit: keyof typeof RC_UNITS.elapsed }
  initial: string
  final: string
}

type Sample = { timeSeconds: number; voltageVolts: number; currentAmps: number }
export type RCReport = Sample & {
  resistanceOhms: number
  capacitanceFarads: number
  initialVolts: number
  finalVolts: number
  tauSeconds: number
  fiveTauSeconds: number
  energyJoules: number
  chargeCoulombs: number
  samples: Sample[]
}
export type RCResult = { ok: true; report: RCReport } | { ok: false; field: keyof RCInput }

function decimal(input: string): number {
  if (input.length > 32) return NaN
  const text = normalizeDecimalDigits(input.trim()).replace(/[,٫．]/g, '.')
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : NaN
}

export function calculateRC(input: RCInput): RCResult {
  const resistanceOhms = decimal(input.resistance.value) * RC_UNITS.resistance[input.resistance.unit]
  if (!(resistanceOhms >= 0.001 && resistanceOhms <= 1e12)) return { ok: false, field: 'resistance' }
  const capacitanceFarads = decimal(input.capacitance.value) * RC_UNITS.capacitance[input.capacitance.unit]
  if (!(capacitanceFarads >= 1e-12 && capacitanceFarads <= 1000)) return { ok: false, field: 'capacitance' }
  const initialVolts = decimal(input.initial)
  if (!(initialVolts >= 0 && initialVolts <= 1e6)) return { ok: false, field: 'initial' }
  const finalVolts = decimal(input.final)
  if (!(finalVolts >= 0 && finalVolts <= 1e6)) return { ok: false, field: 'final' }
  const timeSeconds = decimal(input.elapsed.value) * RC_UNITS.elapsed[input.elapsed.unit]
  if (!(timeSeconds >= 0 && timeSeconds <= 1e9)) return { ok: false, field: 'elapsed' }

  const tauSeconds = resistanceOhms * capacitanceFarads
  function sample(time: number): Sample {
    const ratio = time / tauSeconds
    const remaining = Math.exp(-ratio)
    // expm1 retains the small voltage change when elapsed time is much less than RC.
    const voltageVolts = initialVolts * remaining + finalVolts * -Math.expm1(-ratio)
    const currentAmps = ((finalVolts - initialVolts) / resistanceOhms) * remaining
    return { timeSeconds: time, voltageVolts, currentAmps: currentAmps === 0 ? 0 : currentAmps }
  }
  const reading = sample(timeSeconds)
  return {
    ok: true,
    report: {
      resistanceOhms, capacitanceFarads, initialVolts, finalVolts,
      tauSeconds, fiveTauSeconds: 5 * tauSeconds,
      ...reading,
      energyJoules: 0.5 * capacitanceFarads * reading.voltageVolts ** 2,
      chargeCoulombs: capacitanceFarads * reading.voltageVolts,
      samples: [0, 1, 2, 3, 4, 5].map(multiple => sample(multiple * tauSeconds)),
    },
  }
}
