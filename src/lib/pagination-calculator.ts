import { normalizeDecimalDigits } from './decimal-digits'

const maximum = BigInt(Number.MAX_SAFE_INTEGER)

export type PaginationInput = {
  total: string
  size: string
  page: string
}

type PaginationReport = {
  totalRecords: number
  page: number
  pageCount: number
  limit: number
  offset: number
  firstRecord: number | null
  lastRecord: number | null
}

type PaginationResult =
  | { ok: true; report: PaginationReport }
  | { ok: false; error: keyof PaginationInput }
  | { ok: false; error: 'outOfRange'; lastPage: number }

function parseInteger(value: string, minimum: bigint) {
  const trimmed = value.trim()
  if (trimmed.length > 16) return null
  const digits = normalizeDecimalDigits(trimmed)
  if (!/^[0-9]{1,16}$/.test(digits)) return null
  const parsed = BigInt(digits)
  return parsed >= minimum && parsed <= maximum ? parsed : null
}

export function calculatePagination(input: PaginationInput): PaginationResult {
  const total = parseInteger(input.total, 0n)
  if (total === null) return { ok: false, error: 'total' }
  const size = parseInteger(input.size, 1n)
  if (size === null) return { ok: false, error: 'size' }
  const page = parseInteger(input.page, 1n)
  if (page === null) return { ok: false, error: 'page' }

  const pageCount = (total + size - 1n) / size
  const lastPage = pageCount === 0n ? 1n : pageCount
  if (page > lastPage) return { ok: false, error: 'outOfRange', lastPage: Number(lastPage) }

  const offset = (page - 1n) * size
  const upperBound = offset + size
  const end = upperBound < total ? upperBound : total
  return {
    ok: true,
    report: {
      totalRecords: Number(total),
      page: Number(page),
      pageCount: Number(pageCount),
      limit: Number(size),
      offset: Number(offset),
      firstRecord: total === 0n ? null : Number(offset + 1n),
      lastRecord: total === 0n ? null : Number(end),
    },
  }
}
