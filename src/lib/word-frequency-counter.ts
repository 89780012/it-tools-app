import type { Locale } from '@/i18n/config'

export const wordFrequencyInputLimit = 30_000
export const wordFrequencyPreviewLimit = 10

type WordFrequencyReport = {
  locale: Locale
  matchCase: boolean
  total: number
  unique: number
  words: { word: string; count: number }[]
}

type WordFrequencyResult =
  | { ok: true; report: WordFrequencyReport }
  | { ok: false; error: 'empty' | 'tooLong' | 'noWords' | 'unsupported' }

export function countWordFrequencies(text: string, locale: Locale, matchCase: boolean): WordFrequencyResult {
  if (text.length > wordFrequencyInputLimit) return { ok: false, error: 'tooLong' }
  if (!text.trim()) return { ok: false, error: 'empty' }
  if (typeof Intl.Segmenter !== 'function') return { ok: false, error: 'unsupported' }

  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' })
  const counts = new Map<string, number>()
  let total = 0

  for (const { segment, isWordLike } of segmenter.segment(text.normalize('NFC'))) {
    if (!isWordLike || !/\p{L}/u.test(segment)) continue
    const word = matchCase ? segment : segment.toLocaleLowerCase(locale).normalize('NFC')
    counts.set(word, (counts.get(word) ?? 0) + 1)
    total++
  }

  if (total === 0) return { ok: false, error: 'noWords' }

  // Map iteration and stable sorting preserve first occurrence for equal counts.
  const words = Array.from(counts, ([word, count]) => ({ word, count }))
    .sort((left, right) => right.count - left.count)
  return { ok: true, report: { locale, matchCase, total, unique: counts.size, words } }
}
