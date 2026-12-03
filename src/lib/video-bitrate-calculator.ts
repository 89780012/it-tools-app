export const VIDEO_MODES = ['estimateSize', 'targetBitrate'] as const
const durationFactors = { seconds: 1n, minutes: 60n, hours: 3600n }
const sizeFactors = { MB: 1000n ** 2n, MiB: 1024n ** 2n, GB: 1000n ** 3n, GiB: 1024n ** 3n }
export const DURATION_UNITS = ['seconds', 'minutes', 'hours'] as const
export const SIZE_UNITS = ['MB', 'MiB', 'GB', 'GiB'] as const

export type VideoMode = (typeof VIDEO_MODES)[number]
export type VideoInput = {
  mode: VideoMode
  duration: string
  durationUnit: (typeof DURATION_UNITS)[number]
  video: string
  audio: string
  size: string
  sizeUnit: (typeof SIZE_UNITS)[number]
}

export type VideoField = 'duration' | 'video' | 'audio' | 'size'
export type VideoResult = { ok: true; value: number; totalBitrate: number }
  | { ok: false; field: VideoField; error: 'positive' | 'audioRange' | 'audioBudget' }

const digitSets = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '０１２３４５６７８９']

function parseThousandths(input: string): bigint | undefined {
  if (input.length > 32) return undefined
  const text = input.trim()
    .replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(digitSets.find(set => set.includes(digit))!.indexOf(digit)))
    .replace(/[,٫．]/g, '.')
  if (!/^(?:\d{1,7}(?:\.\d{1,3})?|\.\d{1,3})$/.test(text)) return undefined
  const [whole, fraction = ''] = text.split('.')
  const value = BigInt(`${whole || '0'}${fraction.padEnd(3, '0')}`)
  if (value <= 1_000_000_000n) return value
}

export function calculateVideoBitrate(input: VideoInput): VideoResult {
  const duration = parseThousandths(input.duration)
  if (!duration) return { ok: false, field: 'duration', error: 'positive' }

  const audio = parseThousandths(input.audio)
  if (audio === undefined) return { ok: false, field: 'audio', error: 'audioRange' }

  const durationMillis = duration * durationFactors[input.durationUnit]
  const unitBytes = sizeFactors[input.sizeUnit]
  if (input.mode === 'estimateSize') {
    const video = parseThousandths(input.video)
    if (!video) return { ok: false, field: 'video', error: 'positive' }
    const totalBitsPerSecond = video + audio
    return {
      ok: true,
      value: Number(totalBitsPerSecond * durationMillis) / Number(8000n * unitBytes),
      totalBitrate: Number(totalBitsPerSecond) / 1000,
    }
  }

  const size = parseThousandths(input.size)
  if (!size) return { ok: false, field: 'size', error: 'positive' }
  const targetBitMillis = size * unitBytes * 8n
  const videoBitMillis = targetBitMillis - audio * durationMillis
  if (videoBitMillis <= 0n) return { ok: false, field: 'size', error: 'audioBudget' }

  const durationScale = Number(durationMillis) * 1000
  return {
    ok: true,
    value: Number(videoBitMillis) / durationScale,
    totalBitrate: Number(targetBitMillis) / durationScale,
  }
}
