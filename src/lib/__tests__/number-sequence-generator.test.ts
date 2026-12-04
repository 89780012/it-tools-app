import { describe, expect, it } from 'vitest'
import { generateNumberSequence, MAX_SEQUENCE_ITEMS, type SequenceInputs } from '../number-sequence-generator'

const defaults: SequenceInputs = { start: '1', end: '5', step: '2', padding: '' }

describe('generateNumberSequence', () => {
  it('includes the end only when a step lands on it', () => {
    expect(generateNumberSequence(defaults, 'lines')).toEqual({ ok: true, count: 3, text: '1\n3\n5' })
    expect(generateNumberSequence({ ...defaults, end: '6' }, 'lines')).toEqual({ ok: true, count: 3, text: '1\n3\n5' })
  })

  it('descends across zero with sign-aware padding and a single CSV row', () => {
    expect(generateNumberSequence({ start: '4', end: '-5', step: '2', padding: '3' }, 'csv')).toEqual({
      ok: true, count: 5, text: '004,002,000,-002,-004',
    })
  })

  it('handles equal bounds, a step larger than the range, and numbers wider than the padding', () => {
    expect(generateNumberSequence({ ...defaults, start: '-999', end: '-999', padding: '2' }, 'lines')).toEqual({
      ok: true, count: 1, text: '-999',
    })
    expect(generateNumberSequence({ ...defaults, step: '99' }, 'lines')).toEqual({ ok: true, count: 1, text: '1' })
  })

  it('preserves 30-digit integers and localizes input without changing output digits', () => {
    expect(generateNumberSequence({
      start: ' ９９９９９９９９９９９９９９９９９９９９９９９９９９９９９８ ',
      end: '999999999999999999999999999999', step: '١', padding: '३०',
    }, 'csv')).toEqual({ ok: true, count: 2, text: '999999999999999999999999999998,999999999999999999999999999999' })
    expect(generateNumberSequence({ start: '−۲', end: '＋٠', step: '१', padding: '０' }, 'csv')).toEqual({
      ok: true, count: 3, text: '-2,-1,0',
    })
  })

  it.each<Partial<SequenceInputs> & { error: keyof SequenceInputs }>([
    { start: ' ', error: 'start' },
    { start: '1' + '0'.repeat(30), error: 'start' },
    { end: '2.5', error: 'end' },
    { end: '2,000', error: 'end' },
    { end: '2e3', error: 'end' },
    { end: '0xFF', error: 'end' },
    { step: '0', error: 'step' },
    { step: '-2', error: 'step' },
    { padding: '-1', error: 'padding' },
    { padding: '31', error: 'padding' },
  ])('rejects invalid $error', ({ error, ...inputs }) => {
    expect(generateNumberSequence({ ...defaults, ...inputs }, 'lines')).toEqual({ ok: false, error })
  })

  it('accepts exactly the item limit and rejects a huge range before generating anything', () => {
    const result = generateNumberSequence({ ...defaults, end: String(MAX_SEQUENCE_ITEMS), step: '1' }, 'lines')
    expect(result).toMatchObject({ ok: true, count: MAX_SEQUENCE_ITEMS })
    if (result.ok) expect(result.text.split('\n').slice(-2)).toEqual(['9999', '10000'])
    expect(generateNumberSequence({ ...defaults, end: String(MAX_SEQUENCE_ITEMS + 1), step: '1' }, 'lines')).toEqual({
      ok: false, error: 'limit',
    })
    expect(generateNumberSequence({ ...defaults, start: '9'.repeat(30), end: '-1', step: '1' }, 'csv')).toEqual({
      ok: false, error: 'limit',
    })
  })
})
