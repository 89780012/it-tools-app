import { describe, expect, it } from 'vitest'
import { Buffer } from 'node:buffer'
import { createWavExample, inspectWav, WAV_MAX_BYTES, WAV_MAX_CHUNKS, WavError } from '../wav-file-inspector'

function chunk(id: string, payload: Uint8Array) {
  const bytes = Buffer.alloc(8 + payload.length + payload.length % 2)
  bytes.write(id, 0, 'ascii')
  bytes.writeUInt32LE(payload.length, 4)
  bytes.set(payload, 8)
  return bytes
}

function wave(...chunks: Uint8Array[]) {
  const header = Buffer.from('RIFF\0\0\0\0WAVE', 'ascii')
  const file = Buffer.concat([header, ...chunks])
  file.writeUInt32LE(file.length - 8, 4)
  return file
}

interface FormatOptions {
  codec?: number
  channels?: number
  sampleRate?: number
  bits?: number
  validBits?: number
  extensible?: boolean
}

function format({ codec = 1, channels = 2, sampleRate = 48000, bits = 16, validBits = bits, extensible = false }: FormatOptions = {}) {
  const payload = Buffer.alloc(extensible ? 40 : codec === 3 ? 18 : 16)
  const blockAlign = channels * (bits / 8)
  payload.writeUInt16LE(extensible ? 0xfffe : codec, 0)
  payload.writeUInt16LE(channels, 2)
  payload.writeUInt32LE(sampleRate, 4)
  payload.writeUInt32LE(sampleRate * blockAlign, 8)
  payload.writeUInt16LE(blockAlign, 12)
  payload.writeUInt16LE(bits, 14)
  if (extensible) {
    payload.writeUInt16LE(22, 16)
    payload.writeUInt16LE(validBits, 18)
    payload.writeUInt32LE(3, 20)
    payload.set(Buffer.from('0000000000001000800000aa00389b71', 'hex'), 24)
    payload.writeUInt32LE(codec, 24)
  }
  return chunk('fmt ', payload)
}

const emptyData = chunk('data', Buffer.alloc(0))

function reject(bytes: Uint8Array, code: WavError['code'], offset = 0) {
  expect(() => inspectWav(bytes)).toThrow(WavError)
  expect(() => inspectWav(bytes)).toThrow(expect.objectContaining({ code, offset }))
}

describe('WAV file inspection', () => {
  it('reads the example, preserving chunk order and excluding padding from payload sizes', () => {
    expect(inspectWav(createWavExample())).toEqual({
      codec: 'pcm', extensible: false, channels: 1, sampleRateHz: 8000, bitsPerSample: 8,
      validBitsPerSample: 8, channelMask: null, byteRate: 8000, blockAlign: 1,
      sampleFrames: 8000, durationSeconds: 1, dataBytes: 8000, fileBytes: 8054, trailingBytes: 0,
      chunks: [{ id: 'fmt ', offset: 12, size: 16 }, { id: 'JUNK', offset: 36, size: 1 }, { id: 'data', offset: 46, size: 8000 }],
    })
  })

  it('counts interleaved stereo frames and handles a view into a larger buffer', () => {
    const file = wave(format(), chunk('data', Buffer.alloc(96000)))
    const wrapped = Buffer.concat([Buffer.alloc(10), file, Buffer.alloc(1)])
    const report = inspectWav(wrapped.subarray(10))
    expect(report).toMatchObject({ channels: 2, sampleFrames: 24000, durationSeconds: 0.5, trailingBytes: 1 })
  })

  it.each([32, 64])('reads %i-bit IEEE float', bits => {
    const report = inspectWav(wave(format({ codec: 3, bits }), chunk('data', Buffer.alloc(bits / 4))))
    expect(report).toMatchObject({ codec: 'float', bitsPerSample: bits, sampleFrames: 1 })
  })

  it('reads 20 valid bits in a 24-bit extensible container, using the full width for alignment', () => {
    const report = inspectWav(wave(format({ extensible: true, bits: 24, validBits: 20 }), chunk('data', Buffer.alloc(12))))
    expect(report).toMatchObject({
      codec: 'pcm', extensible: true, bitsPerSample: 24, validBitsPerSample: 20, channelMask: 3, sampleFrames: 2,
    })
  })

  it('accepts extensible float and zero sample frames', () => {
    expect(inspectWav(wave(format({ codec: 3, extensible: true, bits: 64 }), emptyData)))
      .toMatchObject({ codec: 'float', sampleFrames: 0, durationSeconds: 0 })
  })

  it('includes a trailing metadata chunk inside the RIFF size', () => {
    const report = inspectWav(wave(format(), emptyData, chunk('LIST', Buffer.from('INFO'))))
    expect(report.chunks.at(-1)).toEqual({ id: 'LIST', offset: 44, size: 4 })
    expect(report.trailingBytes).toBe(0)
  })

  it.each(['RF64', 'BW64', 'RIFX'])('rejects the unsupported %s container', signature => {
    const file = wave(format(), emptyData)
    file.write(signature)
    reject(file, 'container')
  })

  it('distinguishes missing headers and truncated containers', () => {
    reject(new Uint8Array(0), 'signature')
    reject(Buffer.from('RIFF\x04\x00\x00\x00AVI ', 'ascii'), 'signature')
    reject(createWavExample().subarray(0, -1), 'truncated', 4)
    const tooShort = wave(format(), emptyData)
    tooShort.writeUInt32LE(0, 4)
    reject(tooShort, 'truncated', 4)
  })

  it('requires an odd chunk’s padding and complete chunk headers inside the declared RIFF size', () => {
    const missingPad = wave(format({ channels: 1, bits: 8 }), chunk('data', Buffer.alloc(1)).subarray(0, -1))
    reject(missingPad, 'truncated', 36)
    const shortHeader = wave(format(), emptyData.subarray(0, 7))
    reject(shortHeader, 'truncated', 36)
  })

  it('requires one format chunk followed by one data chunk', () => {
    reject(wave(format()), 'layout', 36)
    reject(wave(emptyData, format()), 'layout', 12)
    reject(wave(format(), format(), emptyData), 'layout', 36)
    reject(wave(format(), emptyData, emptyData), 'layout', 44)
  })

  it('rejects compressed formats and unrecognized extensible GUIDs', () => {
    reject(wave(format({ codec: 6, bits: 8 }), emptyData), 'codec', 12)
    const otherGuid = format({ extensible: true })
    otherGuid[47] ^= 1
    reject(wave(otherGuid, emptyData), 'codec', 12)
  })

  it('rejects short extensible headers and invalid valid-bit counts', () => {
    const shortExtension = format({ extensible: true })
    shortExtension.writeUInt16LE(21, 24)
    reject(wave(shortExtension, emptyData), 'format', 12)
    reject(wave(format({ extensible: true, bits: 24, validBits: 25 }), emptyData), 'format', 12)
    reject(wave(format({ extensible: true, codec: 3, bits: 32, validBits: 24 }), emptyData), 'format', 12)
  })

  it('rejects zero sample rates, zero channels and inconsistent alignment or byte rates', () => {
    reject(wave(format({ sampleRate: 0 }), emptyData), 'format', 12)
    reject(wave(format({ channels: 0 }), emptyData), 'format', 12)
    const wrongAlignment = format()
    wrongAlignment.writeUInt16LE(2, 20)
    reject(wave(wrongAlignment, emptyData), 'format', 12)
    const wrongByteRate = format()
    wrongByteRate.writeUInt32LE(42, 16)
    reject(wave(wrongByteRate, emptyData), 'format', 12)
  })

  it('rejects leftover bytes that do not make a complete sample frame', () => {
    reject(wave(format(), chunk('data', Buffer.alloc(6))), 'frames', 36)
  })

  it('accepts 256 chunks and rejects the next chunk before reading its payload', () => {
    const junk = chunk('JUNK', Buffer.alloc(0))
    const extras = Array.from({ length: WAV_MAX_CHUNKS - 2 }, () => junk)
    const file = wave(format(), ...extras, emptyData)
    expect(inspectWav(file).chunks).toHaveLength(WAV_MAX_CHUNKS)
    reject(wave(format(), ...extras, emptyData, junk), 'chunks', file.length)
  })

  it('accepts 64 MiB and rejects a file one byte over the limit', () => {
    const file = Buffer.alloc(WAV_MAX_BYTES)
    file.set(wave(format(), emptyData))
    expect(inspectWav(file).fileBytes).toBe(WAV_MAX_BYTES)
    reject(new Uint8Array(WAV_MAX_BYTES + 1), 'size')
  })
})
