import { describe, expect, it, vi } from 'vitest'
import { countWordFrequencies, wordFrequencyInputLimit } from '../word-frequency-counter'

describe('countWordFrequencies', () => {
  it('counts exact words and sorts by frequency, keeping source order for ties', () => {
    expect(countWordFrequencies('Zebra, tea! Tea zebra. melt melt RFC3339 42 3.14 🐈', 'en', false)).toEqual({
      ok: true,
      report: {
        locale: 'en', matchCase: false, total: 7, unique: 4,
        words: [
          { word: 'zebra', count: 2 },
          { word: 'tea', count: 2 },
          { word: 'melt', count: 2 },
          { word: 'rfc3339', count: 1 },
        ],
      },
    })
  })

  it('merges canonical equivalents and distinguishes capitalization on request', () => {
    const text = 'Cafe\u0301 CAFÉ Café cafe'
    expect(countWordFrequencies(text, 'fr', false)).toMatchObject({
      report: { total: 4, unique: 2, words: [{ word: 'café', count: 3 }, { word: 'cafe', count: 1 }] },
    })
    expect(countWordFrequencies(text, 'fr', true)).toMatchObject({
      report: {
        matchCase: true, total: 4, unique: 3,
        words: [{ word: 'Café', count: 2 }, { word: 'CAFÉ', count: 1 }, { word: 'cafe', count: 1 }],
      },
    })
  })

  it('segments Chinese without spaces and keeps right-to-left and supplementary letters', () => {
    expect(countWordFrequencies('你好世界你好', 'zh', false)).toMatchObject({
      report: { words: [{ word: '你好', count: 2 }, { word: '世界', count: 1 }] },
    })
    expect(countWordFrequencies('كتاب ١٢ كتاب 𠮷', 'ar', false)).toMatchObject({
      report: { total: 3, words: [{ word: 'كتاب', count: 2 }, { word: '𠮷', count: 1 }] },
    })
  })

  it('handles empty text and text made of numbers, punctuation, and emoji', () => {
    expect(countWordFrequencies('  \u00a0\n', 'en', false)).toEqual({ ok: false, error: 'empty' })
    expect(countWordFrequencies('42.0 ١٢ 📎 !', 'ar', false)).toEqual({ ok: false, error: 'noWords' })
  })

  it('accepts the exact UTF-16 limit and rejects an additional code unit', () => {
    const text = '𠮷'.repeat(wordFrequencyInputLimit / 2)
    expect(text.length).toBe(wordFrequencyInputLimit)
    expect(countWordFrequencies(text, 'zh', false)).toMatchObject({ ok: true })
    expect(countWordFrequencies(text + ' ', 'zh', false)).toEqual({ ok: false, error: 'tooLong' })
  })

  it('reports an unavailable browser segmenter', () => {
    vi.stubGlobal('Intl', {})
    try {
      expect(countWordFrequencies('a word', 'en', false)).toEqual({ ok: false, error: 'unsupported' })
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
