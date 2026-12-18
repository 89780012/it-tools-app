import { normalizeDecimalDigits } from './decimal-digits'

export const bloomFields = ['items', 'target'] as const
export type BloomFilterInputs = Record<typeof bloomFields[number], string>

export const maxBloomItems = 1_000_000_000
export const minBloomTargetPercent = 0.000001
export const maxBloomTargetPercent = 99

function parseTargetPercent(source: string) {
  const normalized = normalizeDecimalDigits(source.trim()).replace(/[,٫．，]/g, '.')
  return /^(?:\d{1,2}|\d{0,2}\.\d{1,6})$/.test(normalized) ? Number(normalized) : NaN
}

// Expected occupancy for uniformly distributed, independent writes, computed
// with log1p and expm1 to retain precision for large arrays and small rates.
function occupancy(bits: number, writes: number) {
  return -Math.expm1(writes * Math.log1p(-1 / bits))
}

export function calculateBloomFilter(input: BloomFilterInputs) {
  const normalizedItems = normalizeDecimalDigits(input.items.trim())
  const items = Number(normalizedItems)
  if (!/^\d{1,10}$/.test(normalizedItems) || items < 1 || items > maxBloomItems) {
    return { ok: false, field: 'items' } as const
  }
  const targetPercent = parseTargetPercent(input.target)
  if (!(targetPercent >= minBloomTargetPercent && targetPercent <= maxBloomTargetPercent)) {
    return { ok: false, field: 'target' } as const
  }

  const target = targetPercent / 100
  const logTarget = Math.log(target)
  // The continuous optimum has half the bits set and k = -log2(target).
  // Required bits increase beyond that k, including under the finite-array
  // occupancy formula. Whole-byte rounding can favor smaller k on ties.
  const maxHashCount = Math.ceil(-Math.log2(target))
  const tolerance = 8 * Number.EPSILON * Math.max(1, Math.abs(logTarget))
  let best = { bytes: Infinity, hashCount: 0, fill: 0 }

  for (let hashCount = 1; hashCount <= maxHashCount; hashCount++) {
    const writes = items * hashCount
    // Solve (1 - (1 - 1 / bits)^writes)^k <= target for bits.
    const logUnoccupied = Math.log1p(-Math.exp(logTarget / hashCount))
    const requiredBytes = -1 / (8 * Math.expm1(logUnoccupied / writes))
    let bytes = Math.max(1, Math.floor(requiredBytes))
    let fill = occupancy(bytes * 8, writes)
    // Check the lower whole byte and allow for floating-point error at equality.
    if (hashCount * Math.log(fill) > logTarget + tolerance) {
      bytes++
      fill = occupancy(bytes * 8, writes)
    }
    if (bytes < best.bytes) best = { bytes, hashCount, fill }
  }

  return {
    ok: true,
    report: {
      method: 'independent-uniform-hash-approximation',
      expectedDistinctItems: items,
      targetFalsePositivePercent: targetPercent,
      bitCount: best.bytes * 8,
      byteCount: best.bytes,
      hashCount: best.hashCount,
      estimatedFalsePositivePercent: 100 * best.fill ** best.hashCount,
      expectedFillPercent: 100 * best.fill,
    },
  } as const
}
