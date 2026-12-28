import { describe, expect, it } from 'vitest'
import { simulateTokenBucket, tokenBucketExample, tokenBucketLimits, type TokenBucketInput } from '../token-bucket-simulator'

const run = (edits: Partial<TokenBucketInput> = {}) => simulateTokenBucket({ ...tokenBucketExample, ...edits })

describe('simulateTokenBucket', () => {
  it('replays a burst, accounts for fractional refill and distinguishes rejection reasons', () => {
    expect(run()).toEqual({
      ok: true,
      report: {
        capacityTokens: 5, refillTokensPerSecond: 2.5, initialTokens: 5, allowed: 4, rejected: 3,
        rows: [
          { line: 1, elapsedMs: 0, costTokens: 4, remainingTokens: 1, status: 'allowed', waitMs: 0 },
          { line: 2, elapsedMs: 0, costTokens: 2, remainingTokens: 1, status: 'insufficient', waitMs: 400 },
          { line: 3, elapsedMs: 200, costTokens: 1, remainingTokens: 0.5, status: 'allowed', waitMs: 0 },
          { line: 4, elapsedMs: 500, costTokens: 2, remainingTokens: 1.25, status: 'insufficient', waitMs: 300 },
          { line: 5, elapsedMs: 1000, costTokens: 2.5, remainingTokens: 0, status: 'allowed', waitMs: 0 },
          { line: 6, elapsedMs: 3500, costTokens: 6, remainingTokens: 5, status: 'overCapacity', waitMs: null },
          { line: 7, elapsedMs: 4000, costTokens: 5, remainingTokens: 0, status: 'allowed', waitMs: 0 },
        ],
      },
    })
  })

  it('refills from time zero, rounds only the wait and keeps source line numbers', () => {
    const result = run({ capacity: '.001', rate: '.003', initial: '0', requests: '\r\n1, .001\r333,.001\n334,.001\n' })
    expect(result).toMatchObject({ ok: true, report: { allowed: 1, rejected: 2, rows: [
      { line: 2, remainingTokens: 0.000003, status: 'insufficient', waitMs: 333 },
      { line: 3, remainingTokens: 0.000999, status: 'insufficient', waitMs: 1 },
      { line: 4, remainingTokens: 0, status: 'allowed', waitMs: 0 },
    ] } })
  })

  it('caps large refills exactly and produces safe full-range wait values', () => {
    const max = String(tokenBucketLimits.tokens)
    const requests = `0,${max}\n${tokenBucketLimits.elapsedMs},${max}`
    expect(run({ capacity: max, rate: max, initial: max, requests }))
      .toMatchObject({ ok: true, report: { allowed: 2, rows: [{ remainingTokens: 0 }, { remainingTokens: 0 }] } })
    expect(run({ capacity: max, rate: '.001', initial: '0', requests: `0,${max}` }))
      .toMatchObject({ ok: true, report: { rows: [{ waitMs: 1_000_000_000_000 }] } })
  })

  it.each([
    ['capacity', '0'], ['capacity', '1000000.001'], ['capacity', '1e2'],
    ['rate', '0.0009'], ['rate', '-2'], ['rate', ''],
    ['initial', '-0.001'], ['initial', '5.001'], ['initial', '5.0000'],
  ] as const)('validates %s (%s)', (field, value) => {
    expect(run({ [field]: value })).toEqual({ ok: false, issue: { field, code: field } })
  })

  it.each([
    ['\r\n\n', 'empty', undefined],
    ['0,1\n\n2,1,1', 'format', 3],
    ['1.5,1', 'time', 1], ['-1,1', 'time', 1], [',1', 'time', 1],
    ['604800001,1', 'time', 1],
    ['0,0', 'cost', 1], ['0,1e-2', 'cost', 1], ['0,1000000.001', 'cost', 1],
    ['1,1\n\n0,1', 'order', 3],
  ] as const)('reports the offending line for trace %j', (requests, code, line) => {
    expect(run({ requests })).toEqual({ ok: false, issue: { field: 'requests', code, ...(line && { line }) } })
  })

  it('accepts the published input limits and rejects the next row or code unit', () => {
    const requests = '0,1\n'.repeat(tokenBucketLimits.requests)
    const padded = requests.padEnd(tokenBucketLimits.inputLength)
    expect(run({ requests: padded })).toMatchObject({ ok: true, report: { allowed: 5, rejected: 495 } })
    expect(run({ requests: padded + ' ' })).toEqual({ ok: false, issue: { field: 'requests', code: 'inputLimit' } })
    expect(run({ requests: requests + '\n0,1' })).toEqual({
      ok: false, issue: { field: 'requests', code: 'rowLimit', line: tokenBucketLimits.requests + 2 },
    })
  })
})
