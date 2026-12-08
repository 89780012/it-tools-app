export const WAV_MAX_BYTES = 64 * 1024 * 1024
export const WAV_MAX_CHUNKS = 256

type WavErrorCode = 'size' | 'container' | 'signature' | 'truncated' | 'chunks' | 'layout' | 'codec' | 'format' | 'frames'

export class WavError extends Error {
  constructor(readonly code: WavErrorCode, readonly offset = 0) {
    super(code)
  }
}

interface WavChunk {
  id: string
  offset: number
  size: number
}

function fourCC(view: DataView, offset: number) {
  return String.fromCharCode(
    view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3),
  )
}

// The standard WAVE extensible GUID identifies the codec in its first four bytes.
const waveGuidSuffix = [0, 0, 0x10, 0, 0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71]

function readFormat(view: DataView, chunk: WavChunk) {
  const start = chunk.offset + 8
  const invalid = new WavError('format', chunk.offset)
  if (chunk.size < 16 || chunk.size === 17) throw invalid

  const formatTag = view.getUint16(start, true)
  const channels = view.getUint16(start + 2, true)
  const sampleRateHz = view.getUint32(start + 4, true)
  const byteRate = view.getUint32(start + 8, true)
  const blockAlign = view.getUint16(start + 12, true)
  const bitsPerSample = view.getUint16(start + 14, true)
  const extensionSize = chunk.size >= 18 ? view.getUint16(start + 16, true) : 0
  if (chunk.size >= 18 && extensionSize > chunk.size - 18) throw invalid

  const extensible = formatTag === 0xfffe
  let codecTag = formatTag
  let validBitsPerSample = bitsPerSample
  let channelMask: number | null = null
  if (extensible) {
    if (extensionSize < 22) throw invalid
    validBitsPerSample = view.getUint16(start + 18, true)
    channelMask = view.getUint32(start + 20, true)
    codecTag = view.getUint32(start + 24, true)
    if (!waveGuidSuffix.every((byte, i) => byte === view.getUint8(start + 28 + i))) {
      throw new WavError('codec', chunk.offset)
    }
  }

  if (codecTag !== 1 && codecTag !== 3) throw new WavError('codec', chunk.offset)
  const codec = codecTag === 1 ? 'pcm' : 'float'
  const supportedBits = codec === 'pcm' ? [8, 16, 24, 32] : [32, 64]
  if (!supportedBits.includes(bitsPerSample) || !validBitsPerSample || validBitsPerSample > bitsPerSample ||
    (codec === 'float' && validBitsPerSample !== bitsPerSample) || !channels || !sampleRateHz ||
    blockAlign !== channels * (bitsPerSample / 8) || byteRate !== sampleRateHz * blockAlign) {
    throw invalid
  }
  return { codec, extensible, channels, sampleRateHz, bitsPerSample, validBitsPerSample, channelMask, byteRate, blockAlign }
}

export function inspectWav(bytes: Uint8Array) {
  if (bytes.byteLength > WAV_MAX_BYTES) throw new WavError('size')
  if (bytes.byteLength < 12) throw new WavError('signature')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const container = fourCC(view, 0)
  if (['RF64', 'BW64', 'RIFX'].includes(container)) throw new WavError('container')
  if (container !== 'RIFF' || fourCC(view, 8) !== 'WAVE') throw new WavError('signature')

  const end = view.getUint32(4, true) + 8
  if (end < 12 || end > bytes.byteLength) throw new WavError('truncated', 4)
  const chunks: WavChunk[] = []
  let formatChunk: WavChunk | undefined
  let dataChunk: WavChunk | undefined

  for (let offset = 12; offset < end;) {
    if (chunks.length === WAV_MAX_CHUNKS) throw new WavError('chunks', offset)
    if (end - offset < 8) throw new WavError('truncated', offset)
    const id = fourCC(view, offset)
    const size = view.getUint32(offset + 4, true)
    const next = offset + 8 + size + size % 2
    if (next > end) throw new WavError('truncated', offset)

    const chunk = { id, offset, size }
    if (id === 'fmt ') {
      if (formatChunk) throw new WavError('layout', offset)
      formatChunk = chunk
    }
    if (id === 'data') {
      if (!formatChunk || dataChunk) throw new WavError('layout', offset)
      dataChunk = chunk
    }
    chunks.push(chunk)
    offset = next
  }

  if (!formatChunk || !dataChunk) throw new WavError('layout', end)
  const format = readFormat(view, formatChunk)
  if (dataChunk.size % format.blockAlign !== 0) throw new WavError('frames', dataChunk.offset)
  const sampleFrames = dataChunk.size / format.blockAlign
  return {
    ...format,
    sampleFrames,
    durationSeconds: sampleFrames / format.sampleRateHz,
    dataBytes: dataChunk.size,
    fileBytes: bytes.byteLength,
    trailingBytes: bytes.byteLength - end,
    chunks,
  }
}

export function createWavExample() {
  const sampleRate = 8000
  const bytes = new Uint8Array(54 + sampleRate)
  const view = new DataView(bytes.buffer)
  bytes.set([82, 73, 70, 70], 0) // RIFF
  bytes.set([87, 65, 86, 69, 102, 109, 116, 32], 8) // WAVEfmt
  view.setUint32(4, bytes.length - 8, true)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // Mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate, true)
  view.setUint16(32, 1, true) // Block alignment
  view.setUint16(34, 8, true)
  bytes.set([74, 85, 78, 75], 36) // JUNK with one payload byte and one pad byte
  view.setUint32(40, 1, true)
  bytes.set([100, 97, 116, 97], 46) // data
  view.setUint32(50, sampleRate, true)
  bytes.fill(128, 54) // One second of silence in unsigned 8-bit PCM
  return bytes
}
