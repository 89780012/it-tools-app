import { describe, expect, it } from 'vitest'
import { calculatePagination, type PaginationInput } from '../pagination-calculator'

const example = { total: '103', size: '25', page: '5' }

describe('calculatePagination', () => {
  it('keeps the requested limit and caps the last record at the dataset size', () => {
    expect(calculatePagination(example)).toEqual({
      ok: true,
      report: { totalRecords: 103, page: 5, pageCount: 5, limit: 25, offset: 100, firstRecord: 101, lastRecord: 103 },
    })
  })

  it.each([
    { total: '100', size: '25', page: '1', pageCount: 4, offset: 0, firstRecord: 1, lastRecord: 25 },
    { total: '100', size: '25', page: '4', pageCount: 4, offset: 75, firstRecord: 76, lastRecord: 100 },
    { total: '1', size: '50', page: '1', pageCount: 1, offset: 0, firstRecord: 1, lastRecord: 1 },
  ])('calculates page $page of $total records at size $size', ({ total, size, page, ...expected }) => {
    expect(calculatePagination({ total, size, page })).toMatchObject({ ok: true, report: expected })
  })

  it('represents empty datasets without an invented range and only permits page 1', () => {
    expect(calculatePagination({ total: '0', size: '25', page: '1' })).toEqual({
      ok: true,
      report: { totalRecords: 0, page: 1, pageCount: 0, limit: 25, offset: 0, firstRecord: null, lastRecord: null },
    })
    expect(calculatePagination({ total: '0', size: '25', page: '2' })).toEqual({ ok: false, error: 'outOfRange', lastPage: 1 })
  })

  it('rejects pages beyond the end instead of clamping them', () => {
    expect(calculatePagination({ ...example, page: '6' })).toEqual({ ok: false, error: 'outOfRange', lastPage: 5 })
  })

  it('accepts supported localized digits, outer whitespace and leading zeroes', () => {
    expect(calculatePagination({ total: '  ０١۰۳ ', size: '२५', page: '５' })).toEqual(calculatePagination(example))
  })

  it('keeps every reported integer exact at the safe-integer limit', () => {
    const max = String(Number.MAX_SAFE_INTEGER)
    expect(calculatePagination({ total: max, size: '4503599627370495', page: '3' })).toEqual({
      ok: true,
      report: {
        totalRecords: Number.MAX_SAFE_INTEGER, page: 3, pageCount: 3, limit: 4503599627370495,
        offset: 9007199254740990, firstRecord: Number.MAX_SAFE_INTEGER, lastRecord: Number.MAX_SAFE_INTEGER,
      },
    })
    expect(calculatePagination({ total: max, size: '1', page: max })).toMatchObject({
      ok: true, report: { pageCount: Number.MAX_SAFE_INTEGER, offset: 9007199254740990 },
    })
  })

  it.each<[keyof PaginationInput, string]>([
    ['total', ''], ['total', '-1'], ['total', '1,000'], ['total', '9007199254740992'],
    ['size', '0'], ['size', '0.5'], ['size', '1e2'], ['size', '0'.repeat(16) + '1'],
    ['page', '0'], ['page', '1 2'], ['page', '0x5'], ['page', '9007199254740992'],
  ])('rejects invalid %s input %s', (field, value) => {
    expect(calculatePagination({ ...example, [field]: value })).toEqual({ ok: false, error: field })
  })
})
