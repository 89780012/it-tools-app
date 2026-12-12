import { describe, expect, it } from 'vitest'
import { Buffer } from 'node:buffer'
import { createWavTrimExample, planWavTrim, readWavTrimSource, WavTrimError } from '../wav-audio-trimmer'
import { inspectWav, WavError } from '../wav-file-inspector'

function chunk(id: string, data: Uint8Array) {
  const output = Buffer.alloc(8 + data.length + data.length % 2)
  output.write(id)
  output.writeUInt32LE(data.length, 4)
  output.set(data, 8)
  return output
}

function fixture({
  data, rate = 8000, channels = 1, bits = 8, float = false, extensible = false,
}: {
  data: Uint8Array; rate?: number; channels?: number; bits?: number; float?: boolean; extensible?: boolean
}) {
  const fmt = Buffer.alloc(extensible ? 42 : 16)
  const block = channels * bits / 8
  fmt.writeUInt16LE(extensible ? 0xfffe : float ? 3 : 1)
  fmt.writeUInt16LE(channels, 2)
  fmt.writeUInt32LE(rate, 4)
  fmt.writeUInt32LE(rate * block, 8)
  fmt.writeUInt16LE(block, 12)
  fmt.writeUInt16LE(bits, 14)
  if (extensible) {
    fmt.writeUInt16LE(24, 16)
    fmt.writeUInt16LE(bits - 4, 18)
    fmt.writeUInt32LE(3, 20)
    fmt.set(Buffer.from('0100000000001000800000aa00389b71', 'hex'), 24)
  }
  const file = Buffer.concat([
    Buffer.from('RIFF\0\0\0\0WAVE'), chunk('fmt ', fmt),
    chunk('JUNK', Buffer.from([5])), chunk('data', data), chunk('LIST', Buffer.from('INFO')),
  ])
  file.writeUInt32LE(file.length - 8, 4)
  return file
}

function trim(bytes: Uint8Array, start: string, end: string) {
  const plan = planWavTrim(readWavTrimSource(bytes), start, end)
  const output = Buffer.concat([plan.header, bytes.subarray(plan.startByte, plan.endByte), plan.padding])
  return { plan, output, report: inspectWav(output) }
}

describe('WAV audio trimming', () => {
  it('copies only the selected interleaved stereo frames and omits auxiliary chunks', () => {
    const samples = Buffer.from(Array.from({ length: 16 }, (_, index) => index))
    const { plan, output, report } = trim(fixture({ data: samples, channels: 2, bits: 16 }), '.000125', '0.000375')
    expect(plan).toMatchObject({ startFrame: 1, endFrame: 3, frameCount: 2, duration: 0.00025 })
    expect(output.subarray(44)).toEqual(samples.subarray(4, 12))
    expect(report).toMatchObject({ channels: 2, sampleRateHz: 8000, bitsPerSample: 16, dataBytes: 8, sampleFrames: 2 })
    expect(report.chunks.map(({ id }) => id)).toEqual(['fmt ', 'data'])
  })

  it('accepts localized decimal notation and snaps exact half-frame ties up', () => {
    const file = fixture({ data: Buffer.from([0, 1, 2, 3, 4]), rate: 1000 })
    const { plan, output, report } = trim(file, ' ٠٫٠٠٠٥ ', '०,००३५')
    expect(plan).toMatchObject({ startFrame: 1, endFrame: 4 })
    expect(output.subarray(44)).toEqual(Buffer.from([1, 2, 3, 0]))
    expect(report.dataBytes).toBe(3)
    expect(output.readUInt32LE(4)).toBe(output.length - 8)
  })

  it('uses the final frame boundary for a blank end and accepts the last single sample', () => {
    const file = fixture({ data: Buffer.from([10, 20, 30]), rate: 44100 })
    const { plan, output } = trim(file, '0.000045351', ' ')
    expect(plan).toMatchObject({ startFrame: 2, endFrame: 3, frameCount: 1 })
    expect(output.subarray(44)).toEqual(Buffer.from([30, 0]))
  })

  it('rebuilds a float fact chunk with the number of frames per channel', () => {
    const samples = Buffer.alloc(24)
    for (let index = 0; index < 6; index++) samples.writeFloatLE(index / 8, index * 4)
    const { output, report } = trim(fixture({ data: samples, channels: 2, bits: 32, float: true }), '0.000125', '')
    expect(report).toMatchObject({ codec: 'float', channels: 2, sampleFrames: 2 })
    expect(report.chunks.map(({ id }) => id)).toEqual(['fmt ', 'fact', 'data'])
    expect(output.readUInt32LE(46)).toBe(2)
    expect(output.subarray(58)).toEqual(samples.subarray(8))
  })

  it('preserves valid bits and channel layout for extensible PCM', () => {
    const samples = Buffer.from(Array.from({ length: 12 }, (_, index) => index))
    const { output, report } = trim(fixture({ data: samples, channels: 2, bits: 24, extensible: true }), '0', '')
    expect(report).toMatchObject({ extensible: true, validBitsPerSample: 20, channelMask: 3, sampleFrames: 2 })
    expect(report.chunks[0].size).toBe(40)
    expect(output.subarray(68)).toEqual(samples)
  })

  it.each([
    ['', '', 'start', 'time'],
    ['1e-3', '', 'start', 'time'],
    ['0', '-0.001', 'end', 'time'],
    ['0', '0.0000000001', 'end', 'time'],
    ['0', '0'.repeat(25), 'end', 'time'],
    ['100000000000000000000000', '', 'start', 'bounds'],
    ['0.01', '', 'start', 'bounds'],
    ['0', '0.01', 'end', 'bounds'],
    ['0.00015', '0.00016', 'end', 'order'],
    ['0.0003', '0.0002', 'end', 'order'],
  ])('rejects seconds %j to %j as %s/%s', (start, end, field, code) => {
    const source = readWavTrimSource(fixture({ data: Buffer.alloc(10) }))
    expect(() => planWavTrim(source, start, end)).toThrow(WavTrimError)
    expect(() => planWavTrim(source, start, end)).toThrow(expect.objectContaining({ field, code }))
  })

  it('rejects invalid containers and incomplete frames via the shared parser', () => {
    expect(() => readWavTrimSource(new Uint8Array(12))).toThrow(WavError)
    expect(() => readWavTrimSource(fixture({ data: Buffer.alloc(3), bits: 16 })))
      .toThrow(expect.objectContaining({ code: 'frames' }))
  })

  it('supplies a one-second recording with two distinct, non-silent tones', () => {
    const bytes = createWavTrimExample()
    const source = readWavTrimSource(bytes)
    const midpoint = source.dataOffset + source.sampleFrames / 2
    const first = bytes.subarray(source.dataOffset, midpoint)
    expect(source.sampleFrames).toBe(source.sampleRateHz)
    expect(new Set(first).size).toBeGreaterThan(20)
    expect(first).not.toEqual(bytes.subarray(midpoint))
  })
})
