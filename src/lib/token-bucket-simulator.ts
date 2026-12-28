export const tokenBucketLimits = {
  tokens: 1_000_000,
  elapsedMs: 604_800_000,
  requests: 500,
  inputLength: 32_000,
} as const

export const tokenBucketSettings = ['capacity', 'rate', 'initial'] as const
type Setting = typeof tokenBucketSettings[number]
export type TokenBucketInput = Record<Setting | 'requests', string>

export const tokenBucketExample: TokenBucketInput = {
  capacity: '5', rate: '2.5', initial: '5',
  requests: '0,4\n0,2\n200,1\n500,2\n1000,2.5\n3500,6\n4000,5',
}

type RequestStatus = 'allowed' | 'insufficient' | 'overCapacity'
type RequestResult = {
  line: number
  elapsedMs: number
  costTokens: number
  remainingTokens: number
  status: RequestStatus
  waitMs: number | null
}

type Issue =
  | { field: Setting; code: Setting }
  | { field: 'requests'; code: 'empty' | 'inputLimit' }
  | { field: 'requests'; code: 'rowLimit' | 'format' | 'time' | 'cost' | 'order'; line: number }

function failure(issue: Issue) {
  return { ok: false, issue } as const
}

function parseMilliTokens(text: string) {
  const value = text.trim()
  if (!/^(?:\d+(?:\.\d{1,3})?|\.\d{1,3})$/.test(value)) return NaN
  const [whole, fraction = ''] = value.split('.')
  return Number(whole) * 1000 + Number(fraction.padEnd(3, '0'))
}

export function simulateTokenBucket(input: TokenBucketInput) {
  const maxMilliTokens = tokenBucketLimits.tokens * 1000
  const capacityMilli = parseMilliTokens(input.capacity)
  if (!(capacityMilli > 0 && capacityMilli <= maxMilliTokens)) return failure({ field: 'capacity', code: 'capacity' })
  const rate = parseMilliTokens(input.rate)
  if (!(rate > 0 && rate <= maxMilliTokens)) return failure({ field: 'rate', code: 'rate' })
  const initial = parseMilliTokens(input.initial)
  if (!(initial >= 0 && initial <= capacityMilli)) return failure({ field: 'initial', code: 'initial' })
  if (input.requests.length > tokenBucketLimits.inputLength) return failure({ field: 'requests', code: 'inputLimit' })

  // A rate in thousandths of a token per second gives microtokens per millisecond.
  const capacity = capacityMilli * 1000
  const fillFromEmptyMs = Math.ceil(capacity / rate)
  let balance = initial * 1000
  let previousMs = 0
  let allowed = 0
  const rows: RequestResult[] = []
  const lines = input.requests.split(/\r\n|[\n\r]/)
  for (const [index, rawLine] of lines.entries()) {
    if (!rawLine.trim()) continue
    const line = index + 1
    if (rows.length === tokenBucketLimits.requests) return failure({ field: 'requests', code: 'rowLimit', line })
    const fields = rawLine.split(',')
    if (fields.length !== 2) return failure({ field: 'requests', code: 'format', line })
    const time = fields[0].trim()
    const elapsedMs = Number(time)
    if (!/^\d+$/.test(time) || elapsedMs > tokenBucketLimits.elapsedMs) return failure({ field: 'requests', code: 'time', line })
    const costMilli = parseMilliTokens(fields[1])
    if (!(costMilli > 0 && costMilli <= maxMilliTokens)) return failure({ field: 'requests', code: 'cost', line })
    if (elapsedMs < previousMs) return failure({ field: 'requests', code: 'order', line })

    // Clamp the elapsed time before multiplying to keep the integer arithmetic exact.
    balance = Math.min(capacity, balance + Math.min(elapsedMs - previousMs, fillFromEmptyMs) * rate)
    previousMs = elapsedMs
    const cost = costMilli * 1000
    let status: RequestStatus
    let waitMs: number | null
    if (cost <= balance) {
      balance -= cost
      allowed++
      status = 'allowed'
      waitMs = 0
    } else if (cost > capacity) {
      status = 'overCapacity'
      waitMs = null
    } else {
      status = 'insufficient'
      waitMs = Math.ceil((cost - balance) / rate)
    }
    rows.push({ line, elapsedMs, costTokens: costMilli / 1000, remainingTokens: balance / 1_000_000, status, waitMs })
  }
  if (!rows.length) return failure({ field: 'requests', code: 'empty' })

  return {
    ok: true,
    report: {
      capacityTokens: capacityMilli / 1000,
      refillTokensPerSecond: rate / 1000,
      initialTokens: initial / 1000,
      allowed,
      rejected: rows.length - allowed,
      rows,
    },
  } as const
}
