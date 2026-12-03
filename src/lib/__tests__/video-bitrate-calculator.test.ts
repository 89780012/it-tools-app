import { describe, expect, it } from 'vitest'
import { calculateVideoBitrate, type VideoInput } from '../video-bitrate-calculator'

const clip: VideoInput = {
  mode: 'estimateSize', duration: '10', durationUnit: 'minutes', video: '4000', audio: '128', size: '300', sizeUnit: 'MB',
}
const budget: VideoInput = { ...clip, mode: 'targetBitrate', video: '' }

describe('calculateVideoBitrate', () => {
  it('estimates file size from average video and audio bitrates', () => {
    expect(calculateVideoBitrate({ ...clip, size: '' })).toEqual({ ok: true, value: 309.6, totalBitrate: 4128 })
  })

  it('deducts the audio bitrate from the total budget', () => {
    expect(calculateVideoBitrate(budget)).toEqual({ ok: true, value: 3872, totalBitrate: 4000 })
  })

  it.each([
    ['MB', 1000], ['MiB', 953.67431640625], ['GB', 1], ['GiB', 0.9313225746154785],
  ] as const)('uses the correct byte multiplier for %s', (sizeUnit, expected) => {
    const silentClip = { ...clip, duration: '10', durationUnit: 'seconds', audio: '0', video: '800000', sizeUnit } as const
    expect(calculateVideoBitrate(silentClip)).toEqual({
      ok: true, value: expected, totalBitrate: 800000,
    })
  })

  it('treats a fractional hour as the equivalent number of seconds', () => {
    const halfHour = { ...clip, duration: '.5', durationUnit: 'hours' } as const
    const seconds = { ...clip, duration: '1800', durationUnit: 'seconds' } as const
    expect(calculateVideoBitrate(halfHour)).toEqual(calculateVideoBitrate(seconds))
    expect(calculateVideoBitrate(halfHour)).toEqual({ ok: true, value: 928.8, totalBitrate: 4128 })
  })

  it.each(['٠٫٥', '۰٫۵', '०.५', '０．５', ' 0,5 '])('parses a supported decimal form: %s', duration => {
    expect(calculateVideoBitrate({ ...clip, duration })).toEqual({ ok: true, value: 15.48, totalBitrate: 4128 })
  })

  it.each(['', '0', '-1', '+1', 'Infinity', '1e3', '1.000,25', '1 234', '0.0001', '1000000.001', '1'.repeat(33)])(
    'rejects invalid duration %j', duration => {
      expect(calculateVideoBitrate({ ...clip, duration })).toEqual({ ok: false, field: 'duration', error: 'positive' })
    },
  )

  it('links malformed values to the active field and permits zero audio', () => {
    expect(calculateVideoBitrate({ ...clip, audio: '-1' })).toEqual({ ok: false, field: 'audio', error: 'audioRange' })
    expect(calculateVideoBitrate({ ...clip, video: '0', audio: '0' })).toEqual({ ok: false, field: 'video', error: 'positive' })
    expect(calculateVideoBitrate({ ...budget, size: '' })).toEqual({ ok: false, field: 'size', error: 'positive' })
    expect(calculateVideoBitrate({ ...budget, audio: '0' })).toEqual({ ok: true, value: 4000, totalBitrate: 4000 })
  })

  it('distinguishes audio-only and over-budget targets from the smallest higher input', () => {
    for (const size of ['9.6', '9.599']) {
      expect(calculateVideoBitrate({ ...budget, size })).toEqual({ ok: false, field: 'size', error: 'audioBudget' })
    }
    expect(calculateVideoBitrate({ ...budget, size: '9.601' })).toEqual({
      ok: true, value: 8 / 600, totalBitrate: 76808 / 600,
    })
  })

  it('keeps the minimum nonzero result and handles the upper input limit', () => {
    expect(calculateVideoBitrate({ ...clip, duration: '.001', durationUnit: 'seconds', video: '.001', audio: '0' }))
      .toEqual({ ok: true, value: 1.25e-10, totalBitrate: 0.001 })
    expect(calculateVideoBitrate({ ...clip, duration: '1000000', durationUnit: 'hours', video: '1000000', audio: '1000000' }))
      .toEqual({ ok: true, value: 900_000_000_000, totalBitrate: 2_000_000 })
  })
})
