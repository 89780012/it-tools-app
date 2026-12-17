import { normalizeDecimalDigits } from './decimal-digits'

export const backoffJitterModes = ['none', 'full', 'equal'] as const
type Jitter = typeof backoffJitterModes[number]

export interface BackoffInputs {
  initialDelay: string
  multiplier: string
  maxDelay: string
  retryCount: string
  jitter: Jitter
}

export const backoffExample: BackoffInputs = {
  initialDelay: '500',
  multiplier: '2',
  maxDelay: '5000',
  retryCount: '5',
  jitter: 'full',
}

const delayLimit = 86_400_000
const retryLimit = 100
const multiplierScale = 100n

function parseWhole(source: string, maximum: number) {
  const text = normalizeDecimalDigits(source.trim())
  if (text.length > String(maximum).length || !/^\d+$/.test(text)) return undefined
  const value = Number(text)
  if (value >= 1 && value <= maximum) return value
}

function parseMultiplier(source: string) {
  const text = normalizeDecimalDigits(source.trim()).replace(/[,٫．，]/g, '.')
  if (!/^\d{1,2}(?:\.\d{1,2})?$/.test(text)) return undefined
  const [whole, fraction = ''] = text.split('.')
  const hundredths = BigInt(whole) * multiplierScale + BigInt(fraction.padEnd(2, '0'))
  if (hundredths >= multiplierScale && hundredths <= 10n * multiplierScale) return hundredths
}

function invalid(field: 'initialDelay' | 'multiplier' | 'maxDelay' | 'retryCount') {
  return { ok: false, field } as const
}

export function calculateBackoff(inputs: BackoffInputs) {
  const initialDelayMs = parseWhole(inputs.initialDelay, delayLimit)
  if (initialDelayMs === undefined) return invalid('initialDelay')
  const multiplier = parseMultiplier(inputs.multiplier)
  if (multiplier === undefined) return invalid('multiplier')
  const maxDelayMs = parseWhole(inputs.maxDelay, delayLimit)
  if (maxDelayMs === undefined) return invalid('maxDelay')
  const retryCount = parseWhole(inputs.retryCount, retryLimit)
  if (retryCount === undefined) return invalid('retryCount')

  const { jitter } = inputs
  const cap = BigInt(maxDelayMs)
  let numerator = BigInt(initialDelayMs)
  let denominator = 1n
  let minimumWaitMs = 0
  let maximumWaitMs = 0

  const schedule = Array.from({ length: retryCount }, (_, index) => {
    // Round the exact exponential term to milliseconds without rounding any intermediate power.
    const rounded = (2n * numerator + denominator) / (2n * denominator)
    const nominalDelayMs = Number(rounded > cap ? cap : rounded)
    numerator *= multiplier
    denominator *= multiplierScale

    const minimumDelayMs = jitter === 'full' ? 0 : jitter === 'equal' ? Math.ceil(nominalDelayMs / 2) : nominalDelayMs
    minimumWaitMs += minimumDelayMs
    maximumWaitMs += nominalDelayMs
    return { retry: index + 1, nominalDelayMs, minimumDelayMs, maximumDelayMs: nominalDelayMs, cumulativeMaxMs: maximumWaitMs }
  })

  return {
    ok: true,
    report: {
      initialDelayMs,
      multiplier: Number(multiplier) / Number(multiplierScale),
      maxDelayMs,
      retryCount,
      jitter,
      minimumWaitMs,
      expectedWaitMs: (minimumWaitMs + maximumWaitMs) / 2,
      maximumWaitMs,
      schedule,
    },
  } as const
}
