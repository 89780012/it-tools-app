import { normalizeDecimalDigits } from './decimal-digits'

export const timecodeRates = {
  '23.976': { nominal: 24, skipped: 0, label: '23.976' },
  '24': { nominal: 24, skipped: 0, label: '24' },
  '25': { nominal: 25, skipped: 0, label: '25' },
  '29.97-ndf': { nominal: 30, skipped: 0, label: '29.97 · NDF' },
  '29.97-df': { nominal: 30, skipped: 2, label: '29.97 · DF' },
  '30': { nominal: 30, skipped: 0, label: '30' },
  '50': { nominal: 50, skipped: 0, label: '50' },
  '59.94-ndf': { nominal: 60, skipped: 0, label: '59.94 · NDF' },
  '59.94-df': { nominal: 60, skipped: 4, label: '59.94 · DF' },
  '60': { nominal: 60, skipped: 0, label: '60' },
} as const

export type TimecodeRate = keyof typeof timecodeRates
export const timecodeRateOptions = ['23.976', '24', '25', '29.97-ndf', '29.97-df', '30', '50', '59.94-ndf', '59.94-df', '60'] as const satisfies readonly TimecodeRate[]
export const timecodeDirections = ['toIndex', 'toTimecode'] as const
export type TimecodeDirection = typeof timecodeDirections[number]
export const timecodeInputLimit = 32

type ConversionError = 'timecodeFormat' | 'timecodeRange' | 'skippedLabel' | 'indexFormat' | 'indexRange'
type Conversion = { ok: true; value: string } | { ok: false; error: ConversionError }

export function lastFrameIndex(rate: TimecodeRate) {
  const { nominal, skipped } = timecodeRates[rate]
  const minutesPerDay = 24 * 60
  return nominal * 60 * minutesPerDay - skipped * (minutesPerDay - minutesPerDay / 10) - 1
}

export function convertTimecode(direction: TimecodeDirection, rate: TimecodeRate, raw: string): Conversion {
  const { nominal, skipped } = timecodeRates[rate]
  const separator = skipped ? ';' : ':'
  const invalidFormat = direction === 'toIndex' ? 'timecodeFormat' : 'indexFormat'
  if (raw.length > timecodeInputLimit) return { ok: false, error: invalidFormat }
  const input = normalizeDecimalDigits(raw.trim())
  const framesPerMinute = nominal * 60

  if (direction === 'toIndex') {
    const match = /^(\d{2}):(\d{2}):(\d{2})([:;])(\d{2})$/.exec(input)
    if (!match || match[4] !== separator) return { ok: false, error: 'timecodeFormat' }
    const hours = Number(match[1])
    const minutes = Number(match[2])
    const seconds = Number(match[3])
    const frames = Number(match[5])
    if (hours >= 24 || minutes >= 60 || seconds >= 60 || frames >= nominal) {
      return { ok: false, error: 'timecodeRange' }
    }
    if (minutes % 10 !== 0 && seconds === 0 && frames < skipped) {
      return { ok: false, error: 'skippedLabel' }
    }
    const elapsedMinutes = hours * 60 + minutes
    const skippedLabels = skipped * (elapsedMinutes - Math.floor(elapsedMinutes / 10))
    const frameIndex = elapsedMinutes * framesPerMinute + seconds * nominal + frames - skippedLabels
    return { ok: true, value: String(frameIndex) }
  }

  if (!/^\d+$/.test(input)) return { ok: false, error: 'indexFormat' }
  const frameIndex = Number(input)
  if (frameIndex > lastFrameIndex(rate)) return { ok: false, error: 'indexRange' }

  // Each ten-minute block begins with a full minute followed by nine shortened minutes.
  const framesPerTenMinutes = framesPerMinute * 10 - skipped * 9
  const completeBlocks = Math.floor(frameIndex / framesPerTenMinutes)
  const remainingFrames = frameIndex % framesPerTenMinutes
  const shortenedMinutes = Math.max(0, Math.floor((remainingFrames - skipped) / (framesPerMinute - skipped)))
  const labelIndex = frameIndex + skipped * (completeBlocks * 9 + shortenedMinutes)
  const totalSeconds = Math.floor(labelIndex / nominal)
  const parts = [Math.floor(totalSeconds / 3600), Math.floor(totalSeconds / 60) % 60, totalSeconds % 60, labelIndex % nominal]
    .map(value => String(value).padStart(2, '0'))
  return { ok: true, value: parts.slice(0, 3).join(':') + separator + parts[3] }
}
