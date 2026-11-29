export const HAR_MAX_INPUT = 2_000_000
export const HAR_MAX_ENTRIES = 1_000
export class HarError extends Error {
  constructor(public code: 'length' | 'json' | 'structure' | 'count' | 'entry' | 'url' | 'method' | 'status' | 'time' | 'size' | 'file' | 'fileSize', public index = 0) { super(code) }
}
export interface HarRequest {
  index: number
  method: string
  url: string
  hostname: string
  status: number
  timeMs: number
  bodyBytes: number | null
}
export interface HarAnalysis {
  summary: {
    requests: number
    hosts: number
    httpErrors: number
    noResponse: number
    knownBodyBytes: string
    unknownBodySizes: number
    slowestMs: number | null
  }
  requests: HarRequest[]
}
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

/** Inspect the request/response/time subset of HAR; never retain headers, cookies or bodies. */
export function analyzeHar(input: string): HarAnalysis {
  if (input.length > HAR_MAX_INPUT) throw new HarError('length')
  let root: unknown
  try { root = JSON.parse(input.replace(/^\uFEFF/, '')) }
  catch { throw new HarError('json') }
  if (!object(root) || !object(root.log) || !Array.isArray(root.log.entries)) throw new HarError('structure')
  if (root.log.entries.length > HAR_MAX_ENTRIES) throw new HarError('count')
  const requests: HarRequest[] = root.log.entries.map((entry: unknown, offset: number) => {
    const index = offset + 1
    if (!object(entry) || !object(entry.request) || !object(entry.response)) throw new HarError('entry', index)
    const { url, method } = entry.request
    if (typeof url !== 'string' || !url || url.length > 4096 || /[\s\u0000-\u001f\u007f\\]/.test(url) || !/^https?:\/\/[^/?#]/i.test(url)) throw new HarError('url', index)
    let parsed: URL
    try { parsed = new URL(url) } catch { throw new HarError('url', index) }
    if (!parsed.hostname || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(url)) throw new HarError('url', index)
    if (typeof method !== 'string' || method.length < 1 || method.length > 32 || /[^!#$%&'*+.^_`|~0-9A-Za-z-]/.test(method)) throw new HarError('method', index)
    const { status, bodySize } = entry.response
    if (typeof status !== 'number' || !Number.isInteger(status) || (status !== 0 && (status < 100 || status > 599))) throw new HarError('status', index)
    const time = entry.time
    if (typeof time !== 'number' || !Number.isFinite(time) || time < 0 || time > 86_400_000) throw new HarError('time', index)
    if (typeof bodySize !== 'number' || !Number.isSafeInteger(bodySize) || bodySize < -1) throw new HarError('size', index)
    return { index, method, url, hostname: parsed.hostname, status, timeMs: time, bodyBytes: bodySize === -1 ? null : bodySize }
  })
  return {
    summary: {
      requests: requests.length,
      hosts: new Set(requests.map(row => row.hostname)).size,
      httpErrors: requests.filter(row => row.status >= 400).length,
      noResponse: requests.filter(row => row.status === 0).length,
      knownBodyBytes: String(requests.reduce((sum, row) => sum + BigInt(row.bodyBytes ?? 0), 0n)),
      unknownBodySizes: requests.filter(row => row.bodyBytes === null).length,
      slowestMs: requests.length ? Math.max(...requests.map(row => row.timeMs)) : null,
    },
    requests,
  }
}

export const HAR_EXAMPLE = JSON.stringify({ log: { version: '1.2', entries: [
  { request: { method: 'GET', url: 'https://example.com/' }, response: { status: 200, bodySize: 2048 }, time: 125.5 },
  { request: { method: 'POST', url: 'https://api.example.com/items?limit=20' }, response: { status: 503, bodySize: 128 }, time: 850 },
  { request: { method: 'GET', url: 'https://example.com/image.png' }, response: { status: 0, bodySize: -1 }, time: 40 },
] } }, null, 2)
