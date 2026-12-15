import { normalizeDecimalDigits } from './decimal-digits'

export const slaDurationUnits = ['day', 'hour', 'minute', 'second'] as const
export type SlaDurationUnit = typeof slaDurationUnits[number]
export const slaPeriodLimitDays = 36_600

const secondsPerUnit: Record<SlaDurationUnit, bigint> = {
  day: 86_400n,
  hour: 3_600n,
  minute: 60n,
  second: 1n,
}

const durationPlaces = 3
const percentPlaces = 6
const durationScale = 10n ** BigInt(durationPlaces)
const fullPercent = 100n * 10n ** BigInt(percentPlaces)
// Milliseconds multiplied by the fraction of the period spent down.
export const slaBudgetPlaces = durationPlaces + percentPlaces + 2

export type SlaInputs = {
  period: string
  periodUnit: SlaDurationUnit
  target: string
  downtime: string
  downtimeUnit: SlaDurationUnit
}

export const slaExample: SlaInputs = {
  period: '30', periodUnit: 'day', target: '99.9', downtime: '50', downtimeUnit: 'minute',
}

function parseDecimal(source: string, places: number): bigint | undefined {
  const trimmed = source.trim()
  if (trimmed.length > 10 + 1 + places) return
  const normalized = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  const match = /^(\d{0,10})(?:\.(\d+))?$/.exec(normalized)
  if (!match) return
  const [, whole, fraction = ''] = match
  if ((!whole && !fraction) || fraction.length > places) return
  return BigInt((whole || '0') + fraction.padEnd(places, '0'))
}

function decimalString(value: bigint, places: number): string {
  const absolute = value < 0n ? -value : value
  const digits = absolute.toString().padStart(places + 1, '0')
  const whole = digits.slice(0, -places)
  const fraction = digits.slice(-places).replace(/0+$/, '')
  return `${value < 0n ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`
}

export function calculateSlaAvailability(input: SlaInputs) {
  const period = parseDecimal(input.period, durationPlaces)
  if (period === undefined || period === 0n) return { ok: false, field: 'period', error: 'period' } as const
  const periodMs = period * secondsPerUnit[input.periodUnit]
  if (periodMs > BigInt(slaPeriodLimitDays) * secondsPerUnit.day * durationScale) {
    return { ok: false, field: 'period', error: 'periodLimit' } as const
  }

  const target = parseDecimal(input.target, percentPlaces)
  if (target === undefined || target > fullPercent) return { ok: false, field: 'target', error: 'target' } as const
  const allowed = periodMs * (fullPercent - target)
  const budget = {
    periodSeconds: decimalString(periodMs, durationPlaces),
    targetPercent: decimalString(target, percentPlaces),
    allowedDowntimeSeconds: decimalString(allowed, slaBudgetPlaces),
  }
  if (!input.downtime.trim()) return { ok: true, report: { ...budget, actual: null } } as const

  const downtime = parseDecimal(input.downtime, durationPlaces)
  if (downtime === undefined) return { ok: false, field: 'downtime', error: 'downtime' } as const
  const downtimeMs = downtime * secondsPerUnit[input.downtimeUnit]
  if (downtimeMs > periodMs) return { ok: false, field: 'downtime', error: 'downtimeLimit' } as const

  const remaining = allowed - downtimeMs * fullPercent
  const roundedPercent = ((periodMs - downtimeMs) * fullPercent + periodMs / 2n) / periodMs
  return {
    ok: true,
    report: {
      ...budget,
      actual: {
        downtimeSeconds: decimalString(downtimeMs, durationPlaces),
        availabilityPercentRounded: decimalString(roundedPercent, percentPlaces),
        remainingBudgetSeconds: decimalString(remaining, slaBudgetPlaces),
        meetsTarget: remaining >= 0n,
      },
    },
  } as const
}
