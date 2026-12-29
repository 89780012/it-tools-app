import { HttpHeadersError, isHttpToken, parseHttpHeaders, trimHttpWhitespace } from './http-headers'

export const corsRequestFieldLimit = 4_096
export const corsResponseTypes = ['actual', 'preflight'] as const

export interface CorsInput {
  origin: string
  type: typeof corsResponseTypes[number]
  credentials: boolean
  method: string
  requestHeaders: string
  response: string
}

export const corsExample: CorsInput = {
  origin: 'https://app.example',
  type: 'preflight',
  credentials: true,
  method: 'PATCH',
  requestHeaders: 'authorization, content-type',
  response: [
    'HTTP/2 204',
    'Access-Control-Allow-Origin: https://app.example',
    'Access-Control-Allow-Credentials: true',
    'Access-Control-Allow-Methods: GET, PATCH',
    'Access-Control-Allow-Headers: Authorization, Content-Type',
    'Vary: Origin',
  ].join('\n'),
}

export type CorsIssue =
  | { field: 'origin' | 'method' | 'requestHeaders'; code: 'requestLimit' }
  | { field: 'origin'; code: 'origin' }
  | { field: 'method'; code: 'method' }
  | { field: 'requestHeaders'; code: 'requestHeaders' }
  | { field: 'response'; code: 'requestLine' | 'statusLine' }
  | { field: 'response'; code: 'headerBlock'; error: HttpHeadersError }

type CorsCheck =
  | { code: 'originAllowed' | 'credentialsAllowed' | 'statusAllowed' | 'methodAllowed' | 'headersAllowed'; passed: true }
  | {
      code: 'originMissing' | 'originMultiple' | 'originMismatch' | 'originWildcard' | 'credentialsDenied'
        | 'statusDenied' | 'methodDenied' | 'methodListInvalid' | 'headerListInvalid'
      passed: false
    }
  | { code: 'headersDenied'; passed: false; names: string[] }

interface CorsReport {
  origin: string
  type: CorsInput['type']
  credentials: boolean
  status: number | null
  preflight?: { method: string; requestHeaders: string[] }
  passed: boolean
  checks: CorsCheck[]
}

type CorsResult = { ok: true; report: CorsReport } | { ok: false; issue: CorsIssue }

const safelistedMethods = new Set(['GET', 'HEAD', 'POST'])

function isSerializedOrigin(value: string) {
  if (value === 'null') return true
  if (!value.startsWith('https://') && !value.startsWith('http://')) return false
  try {
    return new URL(value).origin === value
  } catch {
    return false
  }
}

function parseTokenList(values: string[], caseInsensitive = false): Set<string> | undefined {
  const tokens = new Set<string>()
  for (const value of values) {
    for (const member of value.split(',')) {
      const token = trimHttpWhitespace(member)
      if (!token) continue
      if (!isHttpToken(token)) return undefined
      tokens.add(caseInsensitive ? token.toLowerCase() : token)
    }
  }
  return tokens
}

function checkOrigin(values: string[], origin: string, credentials: boolean): CorsCheck {
  const [value] = values
  if (!values.length) return { code: 'originMissing', passed: false }
  if (values.length === 1 && value === origin) return { code: 'originAllowed', passed: true }
  if (values.length > 1 || value.includes(',')) return { code: 'originMultiple', passed: false }
  if (value === '*') {
    return credentials ? { code: 'originWildcard', passed: false } : { code: 'originAllowed', passed: true }
  }
  return { code: 'originMismatch', passed: false }
}

function checkMethod(values: string[], method: string, credentials: boolean): CorsCheck {
  const methods = parseTokenList(values)
  if (!methods) return { code: 'methodListInvalid', passed: false }
  if (safelistedMethods.has(method) || methods.has(method) || (!credentials && methods.has('*'))) {
    return { code: 'methodAllowed', passed: true }
  }
  return { code: 'methodDenied', passed: false }
}

function checkHeaderNames(values: string[], names: Set<string>, credentials: boolean): CorsCheck {
  const allowed = parseTokenList(values, true)
  if (!allowed) return { code: 'headerListInvalid', passed: false }
  const wildcard = !credentials && allowed.has('*')
  const missing = [...names].filter(name => !allowed.has(name) && (!wildcard || name === 'authorization'))
  return missing.length ? { code: 'headersDenied', passed: false, names: missing } : { code: 'headersAllowed', passed: true }
}

/** Compare one supplied response with the ordinary Fetch CORS and preflight rules. */
export function checkCorsResponse(input: CorsInput): CorsResult {
  const preflight = input.type === 'preflight'
  const { credentials } = input
  const fields = ['origin', ...(preflight ? ['method', 'requestHeaders'] as const : [])] as const
  for (const field of fields) {
    if (input[field].length > corsRequestFieldLimit) return { ok: false, issue: { field, code: 'requestLimit' } }
  }
  const origin = trimHttpWhitespace(input.origin)
  if (!isSerializedOrigin(origin)) return { ok: false, issue: { field: 'origin', code: 'origin' } }

  const method = preflight ? trimHttpWhitespace(input.method) : ''
  const headerNames = preflight ? trimHttpWhitespace(input.requestHeaders) : ''
  const requested = preflight ? parseTokenList([headerNames], true) : new Set<string>()
  if (preflight && !isHttpToken(method)) return { ok: false, issue: { field: 'method', code: 'method' } }
  if (!requested || (preflight && headerNames && !requested.size)) {
    return { ok: false, issue: { field: 'requestHeaders', code: 'requestHeaders' } }
  }

  let parsed: ReturnType<typeof parseHttpHeaders>
  try {
    parsed = parseHttpHeaders(input.response)
  } catch (error) {
    if (!(error instanceof HttpHeadersError)) throw error
    return { ok: false, issue: { field: 'response', code: 'headerBlock', error } }
  }
  if (parsed.startLine && !parsed.startLine.startsWith('HTTP/')) {
    return { ok: false, issue: { field: 'response', code: 'requestLine' } }
  }
  const status = parsed.startLine ? Number(parsed.startLine.split(' ', 2)[1]) : null
  if (preflight && status === null) return { ok: false, issue: { field: 'response', code: 'statusLine' } }

  const headers = new Map<string, string[]>()
  for (const { name, value } of parsed.headers) {
    const key = name.toLowerCase()
    if (!key.startsWith('access-control-allow-')) continue
    const group = headers.get(key)
    if (group) group.push(value)
    else headers.set(key, [value])
  }
  const checks: CorsCheck[] = []
  if (preflight && status !== null) {
    checks.push(status >= 200 && status < 300 ? { code: 'statusAllowed', passed: true } : { code: 'statusDenied', passed: false })
  }
  checks.push(checkOrigin(headers.get('access-control-allow-origin') ?? [], origin, credentials))
  if (credentials) {
    const values = headers.get('access-control-allow-credentials')
    checks.push(values?.length === 1 && values[0] === 'true'
      ? { code: 'credentialsAllowed', passed: true }
      : { code: 'credentialsDenied', passed: false })
  }
  if (preflight) {
    checks.push(checkMethod(headers.get('access-control-allow-methods') ?? [], method, credentials))
    checks.push(checkHeaderNames(headers.get('access-control-allow-headers') ?? [], requested, credentials))
  }

  return {
    ok: true,
    report: {
      origin, type: input.type, credentials, status,
      ...(preflight && { preflight: { method, requestHeaders: [...requested] } }),
      passed: checks.every(check => check.passed),
      checks,
    },
  }
}
