export const MAX_SEQUENCE_ITEMS = 10_000
const maxDigits = 30
const digitSets = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '０１２３４５６７８９']

export const sequenceFields = ['start', 'end', 'step', 'padding'] as const
export type SequenceField = typeof sequenceFields[number]
export type SequenceInputs = Record<SequenceField, string>
export type SequenceFormat = 'lines' | 'csv'
export type SequenceResult =
  | { ok: true; count: number; text: string }
  | { ok: false; error: SequenceField | 'limit' }

function parseInteger(input: string): bigint | undefined {
  const trimmed = input.trim()
  if (trimmed.length > maxDigits + 1) return undefined
  const normalized = trimmed
    .replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(digitSets.find(set => set.includes(digit))!.indexOf(digit)))
    .replace(/[−－]/g, '-')
    .replace(/＋/g, '+')
  if (!/^[+-]?\d{1,30}$/.test(normalized)) return undefined
  return BigInt(normalized)
}

export function generateNumberSequence(inputs: SequenceInputs, format: SequenceFormat): SequenceResult {
  const start = parseInteger(inputs.start)
  if (start === undefined) return { ok: false, error: 'start' }
  const end = parseInteger(inputs.end)
  if (end === undefined) return { ok: false, error: 'end' }
  const step = parseInteger(inputs.step)
  if (step === undefined || step <= 0n) return { ok: false, error: 'step' }
  const padding = inputs.padding.trim() ? parseInteger(inputs.padding) : 0n
  if (padding === undefined || padding < 0n || padding > BigInt(maxDigits)) return { ok: false, error: 'padding' }

  const ascending = start <= end
  const distance = ascending ? end - start : start - end
  const count = distance / step + 1n
  if (count > BigInt(MAX_SEQUENCE_ITEMS)) return { ok: false, error: 'limit' }

  const signedStep = ascending ? step : -step
  const itemCount = Number(count)
  const width = Number(padding)
  const items = Array.from({ length: itemCount }, (_, index) => {
    const value = start + BigInt(index) * signedStep
    const magnitude = (value < 0n ? -value : value).toString().padStart(width, '0')
    return value < 0n ? `-${magnitude}` : magnitude
  })
  return { ok: true, count: itemCount, text: items.join(format === 'csv' ? ',' : '\n') }
}
