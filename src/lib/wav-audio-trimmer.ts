import { normalizeDecimalDigits } from './decimal-digits'
import { createWavExample, inspectWav } from './wav-file-inspector'

export const WAV_TIME_MAX_LENGTH = 24
const fractionDigits = 9
const timeScale = 10n ** BigInt(fractionDigits)

type TrimField = 'start' | 'end'

export class WavTrimError extends Error {
  constructor(readonly field: TrimField, readonly code: 'time' | 'bounds' | 'order') {
    super(code)
  }
}

export function readWavTrimSource(bytes: Uint8Array) {
  const { chunks, codec, extensible, sampleFrames, sampleRateHz, channels, blockAlign } = inspectWav(bytes)
  const formatOffset = chunks.find(chunk => chunk.id === 'fmt ')!.offset + 8
  const dataOffset = chunks.find(chunk => chunk.id === 'data')!.offset + 8
  const formatSize = extensible ? 40 : codec === 'float' ? 18 : 16
  // Retain only the format fields used by PCM/float, including the channel mask.
  const format = new Uint8Array(formatSize)
  format.set(bytes.subarray(formatOffset, formatOffset + (extensible ? 40 : 16)))
  if (extensible) new DataView(format.buffer).setUint16(16, 22, true)
  return { format, codec, dataOffset, sampleFrames, sampleRateHz, channels, blockAlign }
}

function parseTime(raw: string, field: TrimField, sampleRateHz: number, sampleFrames: number) {
  const value = normalizeDecimalDigits(raw.trim()).replace(/[,٫．]/g, '.')
  const match = /^(\d+)(?:\.(\d{1,9}))?$|^\.(\d{1,9})$/.exec(value)
  if (raw.length > WAV_TIME_MAX_LENGTH || !match) throw new WavTrimError(field, 'time')
  const whole = BigInt(match[1] ?? '0')
  const fraction = BigInt((match[2] ?? match[3] ?? '').padEnd(fractionDigits, '0'))
  const scaled = (whole * timeScale + fraction) * BigInt(sampleRateHz)
  // Round to the nearest frame using exact decimal arithmetic. Half ties round up.
  const frame = (scaled + timeScale / 2n) / timeScale
  if (frame > BigInt(sampleFrames)) throw new WavTrimError(field, 'bounds')
  return Number(frame)
}

export function planWavTrim(source: ReturnType<typeof readWavTrimSource>, start: string, end: string) {
  const { format, codec, dataOffset, sampleFrames, sampleRateHz, blockAlign } = source
  const startFrame = parseTime(start, 'start', sampleRateHz, sampleFrames)
  const endFrame = end.trim() ? parseTime(end, 'end', sampleRateHz, sampleFrames) : sampleFrames
  if (endFrame <= startFrame) throw new WavTrimError('end', 'order')

  const frameCount = endFrame - startFrame
  const dataSize = frameCount * blockAlign
  const padding = new Uint8Array(dataSize % 2)
  const factSize = codec === 'float' ? 12 : 0
  const dataHeaderOffset = 20 + format.length + factSize
  const header = new Uint8Array(dataHeaderOffset + 8)
  const view = new DataView(header.buffer)
  header.set([82, 73, 70, 70], 0) // RIFF
  view.setUint32(4, header.length + dataSize + padding.length - 8, true)
  header.set([87, 65, 86, 69, 102, 109, 116, 32], 8) // WAVEfmt
  view.setUint32(16, format.length, true)
  header.set(format, 20)
  if (factSize) {
    const offset = 20 + format.length
    header.set([102, 97, 99, 116], offset) // fact
    view.setUint32(offset + 4, 4, true)
    view.setUint32(offset + 8, frameCount, true)
  }
  header.set([100, 97, 116, 97], dataHeaderOffset) // data
  view.setUint32(dataHeaderOffset + 4, dataSize, true)
  return {
    header, padding, startFrame, endFrame, frameCount,
    startByte: dataOffset + startFrame * blockAlign,
    endByte: dataOffset + endFrame * blockAlign,
    duration: frameCount / sampleRateHz,
  }
}

export function createWavTrimExample() {
  const bytes = createWavExample()
  const { dataOffset, sampleFrames, sampleRateHz } = readWavTrimSource(bytes)
  for (let frame = 0; frame < sampleFrames; frame++) {
    const time = frame / sampleRateHz
    const frequency = time < 0.5 ? 440 : 660
    const envelope = Math.min(1, (time % 0.5) * 80, (0.5 - time % 0.5) * 80)
    bytes[dataOffset + frame] = 128 + Math.round(36 * envelope * Math.sin(2 * Math.PI * frequency * time))
  }
  return bytes
}
