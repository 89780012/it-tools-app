import { normalizeDecimalDigits } from './decimal-digits'

export const runningDistanceUnits = ['km', 'mi'] as const
type DistanceUnit = (typeof runningDistanceUnits)[number]

export type RunningPaceInput = {
  distance: string
  unit: DistanceUnit
  duration: string
}

export const runningPaceExample: RunningPaceInput = { distance: '21.0975', unit: 'km', duration: '1:45:00' }

const distanceScale = 10_000
const kilometersPerMile = 1.609344
const maxDistance = 1000
const maxDurationSeconds = 999 * 3600 + 59 * 60 + 59

function parseDistance(value: string): number {
  const text = normalizeDecimalDigits(value.trim()).replace(/[,٫．，]/g, '.')
  if (!/^(?:[0-9]{1,4}(?:\.[0-9]{1,4})?|\.[0-9]{1,4})$/.test(text)) return 0
  const [whole, fraction = ''] = text.split('.')
  return Number(whole) * distanceScale + Number(fraction.padEnd(4, '0'))
}

function parseDuration(value: string): number {
  const text = normalizeDecimalDigits(value.trim()).replaceAll('：', ':')
  if (/^[0-9]{1,5}:[0-5][0-9]$/.test(text)) {
    const [minutes, seconds] = text.split(':').map(Number)
    return minutes * 60 + seconds
  }
  if (/^[0-9]{1,3}:[0-5][0-9]:[0-5][0-9]$/.test(text)) {
    const [hours, minutes, seconds] = text.split(':').map(Number)
    return hours * 3600 + minutes * 60 + seconds
  }
  return 0
}

export function calculateRunningPace(input: RunningPaceInput) {
  const scaledDistance = parseDistance(input.distance)
  if (scaledDistance === 0 || scaledDistance > maxDistance * distanceScale) {
    return { ok: false, field: 'distance' } as const
  }
  const durationSeconds = parseDuration(input.duration)
  if (durationSeconds === 0 || durationSeconds > maxDurationSeconds) {
    return { ok: false, field: 'duration' } as const
  }

  const distance = scaledDistance / distanceScale
  const kilometers = input.unit === 'km' ? distance : distance * kilometersPerMile
  const miles = input.unit === 'mi' ? distance : distance / kilometersPerMile

  let previousDistance = 0
  let previousTime = 0
  const splits = Array.from({ length: Math.ceil(distance) }, (_, index) => {
    const end = Math.min((index + 1) * distanceScale, scaledDistance)
    // Round cumulative checkpoints so the split times sum to the entered time.
    const elapsedSeconds = Math.round(durationSeconds * end / scaledDistance)
    const split = {
      number: index + 1,
      distance: (end - previousDistance) / distanceScale,
      cumulativeDistance: end / distanceScale,
      seconds: elapsedSeconds - previousTime,
      elapsedSeconds,
    }
    previousDistance = end
    previousTime = elapsedSeconds
    return split
  })

  return {
    ok: true,
    report: {
      distance,
      unit: input.unit,
      durationSeconds,
      secondsPerKilometer: durationSeconds / kilometers,
      secondsPerMile: durationSeconds / miles,
      kilometersPerHour: kilometers * 3600 / durationSeconds,
      milesPerHour: miles * 3600 / durationSeconds,
      splits,
    },
  } as const
}

export type RunningPaceReport = Extract<ReturnType<typeof calculateRunningPace>, { ok: true }>['report']
