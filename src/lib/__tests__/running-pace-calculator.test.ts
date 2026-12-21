import { describe, expect, it } from 'vitest'
import { calculateRunningPace, type RunningPaceInput } from '../running-pace-calculator'

function report(input: Partial<RunningPaceInput>) {
  const result = calculateRunningPace({ distance: '10', unit: 'km', duration: '50:00', ...input })
  if (!result.ok) throw new Error(`Unexpected invalid field: ${result.field}`)
  return result.report
}

describe('calculateRunningPace', () => {
  it('gives pace and speed in both units using the international mile', () => {
    expect(report({})).toMatchObject({
      durationSeconds: 3000, secondsPerKilometer: 300, secondsPerMile: 482.8032,
      kilometersPerHour: 12, milesPerHour: expect.closeTo(12 / 1.609344, 9),
    })
    expect(report({ distance: '5', unit: 'mi', duration: '1:00:00' })).toMatchObject({
      secondsPerMile: 720, secondsPerKilometer: expect.closeTo(720 / 1.609344, 9),
      milesPerHour: 5, kilometersPerHour: expect.closeTo(8.04672, 9),
    })
  })

  it('rounds cumulative checkpoints so a fractional split preserves the full time', () => {
    const { splits } = report({ distance: '3.25', duration: '0:10' })
    expect(splits.map(split => split.seconds)).toEqual([3, 3, 3, 1])
    expect(splits.at(-1)).toEqual({ number: 4, distance: 0.25, cumulativeDistance: 3.25, seconds: 1, elapsedSeconds: 10 })
    expect(report({ distance: '2', duration: '0:01' }).splits.map(split => split.seconds)).toEqual([1, 0])
  })

  it.each([
    [' ٣٫٢٥ ', '٠:١٠'], ['३,२५', '०:१०'], ['３．２５', '０：１０'], ['۳٫۲۵', '۰:۱۰'],
  ])('accepts localized digits and decimal punctuation in %s and %s', (distance, duration) => {
    expect(report({ distance, duration })).toMatchObject({ distance: 3.25, durationSeconds: 10 })
  })

  it('bounds the split plan and handles a single short segment and the maximum time', () => {
    const long = report({ distance: '1000', duration: '999:59:59' })
    expect(long.splits).toHaveLength(1000)
    expect(long.splits.reduce((sum, split) => sum + split.seconds, 0)).toBe(3_599_999)
    expect(long.splits.at(-1)?.elapsedSeconds).toBe(3_599_999)
    expect(report({ distance: '.0001', duration: '0:01' }).splits).toEqual([
      { number: 1, distance: 0.0001, cumulativeDistance: 0.0001, seconds: 1, elapsedSeconds: 1 },
    ])
    expect(report({ duration: '59999:59' }).durationSeconds).toBe(3_599_999)
  })

  it.each(['', '-1', '0', '0.00001', '1.23456', '1000.0001', '1 000', '1e2', '3,25.5'])(
    'rejects invalid distance %j', distance => {
      expect(calculateRunningPace({ distance, unit: 'km', duration: '45:00' })).toEqual({ ok: false, field: 'distance' })
    },
  )

  it.each(['', '0:00', '1:60', '1:9', '4:60:05', '1:00.5', '45', '1000:00:00', '60000:00'])(
    'rejects invalid time %j', duration => {
      expect(calculateRunningPace({ distance: '1', unit: 'mi', duration })).toEqual({ ok: false, field: 'duration' })
    },
  )
})
