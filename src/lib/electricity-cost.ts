import { normalizeDecimalDigits } from './decimal-digits'

export const electricityLimits = {
  days: 366,
  rows: 30,
  characters: 12_000,
  watts: 100_000,
  quantity: 100,
  minutes: 1_440,
  rate: 1_000_000,
} as const

export type ElectricityInputs = { devices: string; days: string; rate: string }

// mW × minutes ÷ 60 is µkWh. Keep the integer numerator until reporting.
const energyDivisor = 60n
const microsPerKWh = 1_000_000n
const powerDecimals = 3
const costDecimals = 4

function parseAmount(value: string, maximum: number, decimals = 0): bigint | undefined {
  const limitDigits = String(maximum).length
  const trimmed = value.trim()
  if (trimmed.length > limitDigits + (decimals ? decimals + 1 : 0)) return undefined
  const normalized = normalizeDecimalDigits(trimmed).replace(/[,٫．，]/g, '.')
  const match = /^(\d*)(?:\.(\d+))?$/.exec(normalized)
  if (!match || (!match[1] && !match[2])) return undefined
  const [, whole, fraction = ''] = match
  if (whole.length > limitDigits || fraction.length > decimals) return undefined
  const scale = 10n ** BigInt(decimals)
  const amount = BigInt(whole || '0') * scale + BigInt(fraction.padEnd(decimals, '0') || '0')
  return amount <= BigInt(maximum) * scale ? amount : undefined
}

function decimal(value: bigint, places: number) {
  const text = value.toString().padStart(places + 1, '0')
  const fraction = text.slice(-places).replace(/0+$/, '')
  const whole = text.slice(0, -places)
  return fraction ? `${whole}.${fraction}` : whole
}

function round(numerator: bigint, denominator: bigint) {
  return (numerator + denominator / 2n) / denominator
}

function estimate(dailyMilliwattMinutes: bigint, days: bigint, rate: bigint) {
  const period = dailyMilliwattMinutes * days
  return {
    dailyKWh: decimal(round(dailyMilliwattMinutes, energyDivisor), 6),
    periodKWh: decimal(round(period, energyDivisor), 6),
    periodCost: decimal(round(period * rate, energyDivisor * microsPerKWh), costDecimals),
  }
}

export function calculateElectricityCost(input: ElectricityInputs) {
  if (input.devices.length > electricityLimits.characters) {
    return { ok: false, field: 'devices', error: 'tooLong' } as const
  }
  const lines = input.devices.split(/\r\n?|\n/)
    .map((text, index) => ({ text: text.trim(), line: index + 1 }))
    .filter(row => row.text)
  if (!lines.length) return { ok: false, field: 'devices', error: 'required' } as const
  if (lines.length > electricityLimits.rows) {
    return { ok: false, field: 'devices', error: 'tooManyRows' } as const
  }
  const days = parseAmount(input.days, electricityLimits.days)
  if (!days) return { ok: false, field: 'days', error: 'days' } as const
  const rate = parseAmount(input.rate, electricityLimits.rate, costDecimals)
  if (rate === undefined) return { ok: false, field: 'rate', error: 'rate' } as const

  const devices = []
  let combined = 0n
  for (const { text, line } of lines) {
    const parts = text.split('|').map(part => part.trim())
    const [name, power, units, runtime] = parts
    if (parts.length !== 4 || !name) return { ok: false, field: 'devices', error: 'rowFormat', line } as const
    const milliwatts = parseAmount(power, electricityLimits.watts, powerDecimals)
    if (milliwatts === undefined) return { ok: false, field: 'devices', error: 'watts', line } as const
    const quantity = parseAmount(units, electricityLimits.quantity)
    if (!quantity) return { ok: false, field: 'devices', error: 'quantity', line } as const
    const minutes = parseAmount(runtime, electricityLimits.minutes)
    if (minutes === undefined) return { ok: false, field: 'devices', error: 'minutes', line } as const

    const dailyMilliwattMinutes = milliwatts * quantity * minutes
    combined += dailyMilliwattMinutes
    devices.push({
      name,
      watts: decimal(milliwatts, powerDecimals),
      quantity: Number(quantity),
      minutesPerDay: Number(minutes),
      ...estimate(dailyMilliwattMinutes, days, rate),
    })
  }

  return {
    ok: true,
    report: {
      days: Number(days),
      ratePerKWh: decimal(rate, costDecimals),
      ...estimate(combined, days, rate),
      devices,
    },
  } as const
}
