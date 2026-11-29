import { describe, expect, it } from 'vitest'
import { analyzeHar, HarError, HAR_EXAMPLE, HAR_MAX_INPUT } from '../har-analyzer'

const entry = () => ({ request: { method: 'GET', url: 'https://EXAMPLE.com:443/path?a=1#part' }, response: { status: 200, bodySize: 10 }, time: 1.25 })
const wrap = (entries: unknown[]) => JSON.stringify({ log: { entries } })
function rejects(input: string, code: string, index = 0) {
  try { analyzeHar(input); throw new Error('Expected HAR rejection') }
  catch (error) { expect(error).toBeInstanceOf(HarError); expect(error).toMatchObject({ code, index }) }
}

describe('HAR inspection', () => {
  it('extracts requests and distinguishes HTTP errors, missing responses and unknown sizes', () => {
    const result = analyzeHar(HAR_EXAMPLE)
    expect(result.summary).toEqual({ requests: 3, hosts: 2, httpErrors: 1, noResponse: 1, knownBodyBytes: '2176', unknownBodySizes: 1, slowestMs: 850 })
    expect(result.requests.map(row => [row.index, row.status, row.timeMs, row.bodyBytes])).toEqual([[1, 200, 125.5, 2048], [2, 503, 850, 128], [3, 0, 40, null]])
  })
  it('accepts empty archives and a single leading BOM', () => {
    expect(analyzeHar('\uFEFF' + wrap([]))).toEqual({ summary: { requests: 0, hosts: 0, httpErrors: 0, noResponse: 0, knownBodyBytes: '0', unknownBodySizes: 0, slowestMs: null }, requests: [] })
    rejects('\uFEFF\uFEFF' + wrap([]), 'json')
  })
  it('preserves URL spelling, method case, order and duplicates while normalizing hostnames', () => {
    const first = entry(), second = entry()
    second.request.url = 'https://example.com:8443/other'; second.request.method = 'get'
    const result = analyzeHar(wrap([first, second, first]))
    expect(result.summary.hosts).toBe(1)
    expect(result.requests.map(row => row.index)).toEqual([1, 2, 3])
    expect(result.requests[0]).toMatchObject({ url: first.request.url, method: 'GET', hostname: 'example.com' })
    expect(result.requests[1].method).toBe('get')
  })
  it('sums safe integer body sizes exactly even beyond Number.MAX_SAFE_INTEGER', () => {
    const row = entry(); row.response.bodySize = Number.MAX_SAFE_INTEGER
    expect(analyzeHar(wrap([row, row, row])).summary.knownBodyBytes).toBe('27021597764222973')
  })
  it('reports max duration, not a sum of overlapping requests', () => {
    const rows = [entry(), entry(), entry()]; rows[1].time = 0; rows[2].time = 86_400_000
    expect(analyzeHar(wrap(rows)).summary.slowestMs).toBe(86_400_000)
  })
  it('does not export headers, cookies, bodies, creator, timestamps or arbitrary properties', () => {
    const row = { ...entry(), request: { ...entry().request, headers: [{ name: 'Authorization', value: 'secret' }], cookies: ['secret'], postData: { text: 'secret' } }, response: { ...entry().response, content: { text: 'secret' } }, startedDateTime: 'secret', comment: 'secret' }
    const result = analyzeHar(JSON.stringify({ log: { entries: [row], creator: 'secret' }, extra: 'secret' }))
    expect(JSON.stringify(result)).not.toContain('secret')
    expect(Object.keys(result.requests[0])).toEqual(['index', 'method', 'url', 'hostname', 'status', 'timeMs', 'bodyBytes'])
  })
  it.each([0, 100, 199, 200, 299, 300, 399, 400, 499, 500, 599])('classifies HTTP status %s', status => {
    const row = entry(); row.response.status = status
    const { summary } = analyzeHar(wrap([row]))
    expect(summary.httpErrors).toBe(status >= 400 ? 1 : 0)
    expect(summary.noResponse).toBe(status === 0 ? 1 : 0)
  })
  it('accepts zero and unknown sizes without confusing the two', () => {
    const row = entry(); row.response.bodySize = 0
    const unknown = entry(); unknown.response.bodySize = -1
    expect(analyzeHar(wrap([row, unknown])).requests.map(r => r.bodyBytes)).toEqual([0, null])
  })
  it.each(['http://localhost/', 'https://[::1]:8080/a', 'https://例え.テスト/道', 'HTTPS://example.com/a%20b'])('parses HTTP URL %s without fetching it', url => {
    const row = entry(); row.request.url = url
    expect(analyzeHar(wrap([row])).requests[0].url).toBe(url)
  })
  it('accepts exactly 1000 entries, 4096 URL characters and a 32-character method', () => {
    const row = entry(); row.request.url = 'https://example.com/' + 'x'.repeat(4096 - 20); row.request.method = 'X'.repeat(32)
    expect(row.request.url.length).toBe(4096)
    expect(analyzeHar(wrap([row])).requests[0].method).toHaveLength(32)
    expect(analyzeHar(wrap(Array.from({ length: 1000 }, entry))).summary.requests).toBe(1000)
    rejects(wrap(Array.from({ length: 1001 }, entry)), 'count')
  })
  it('bounds the raw input before parsing', () => {
    const text = wrap([]).padEnd(HAR_MAX_INPUT, ' ')
    expect(analyzeHar(text).requests).toEqual([])
    rejects(text + ' ', 'length')
  })
  it.each(['', '{', '{"log":', 'NaN', '{"log":{"entries":[],}}'])('rejects invalid JSON %j', text => rejects(text, 'json'))
  it.each([null, [], 42, {}, { log: null }, { log: [] }, { log: {} }, { log: { entries: {} } }])('rejects missing archive structure %j', value => rejects(JSON.stringify(value), 'structure'))
  it.each([null, [], {}, { request: {}, response: [] }, { request: null, response: {} }])('rejects invalid entries %j', value => rejects(wrap([entry(), value]), 'entry', 2))
  const invalidFields: [string, string, unknown][] = [
    ['url', 'url', ''], ['url', 'url', '/relative'], ['url', 'url', 'file:///tmp/a'], ['url', 'url', 'javascript:alert(1)'],
    ['url', 'url', 'https:///x'], ['url', 'url', 'https://x/a b'], ['url', 'url', 'https://x/\n'], ['url', 'url', 'https://x/\u00a0'],
    ['url', 'url', 'https://x/\\bad'], ['url', 'url', 'https://x/\uD800'], ['url', 'url', 'https://x/\uDC00'], ['url', 'url', 'https://x:99999/'],
    ['url', 'url', 'https://x/' + 'x'.repeat(4096)], ['url', 'url', null],
    ['method', 'method', ''], ['method', 'method', 'GET /'], ['method', 'method', '获取'], ['method', 'method', 'X'.repeat(33)], ['method', 'method', null],
    ['method', 'method', 'GET\n'], ['method', 'method', 'GET\r\n'],
    ['status', 'status', -1], ['status', 'status', 99], ['status', 'status', 600], ['status', 'status', 200.5], ['status', 'status', '200'], ['status', 'status', null],
    ['time', 'time', -1], ['time', 'time', 86_400_001], ['time', 'time', '1'], ['time', 'time', null],
    ['bodySize', 'size', -2], ['bodySize', 'size', 0.5], ['bodySize', 'size', Number.MAX_SAFE_INTEGER + 1], ['bodySize', 'size', '0'], ['bodySize', 'size', null],
  ]
  it.each(invalidFields)('rejects invalid %s (%s): %j', (field, code, value) => {
    const row = entry()
    const target = field === 'time' ? row : ['url', 'method'].includes(field) ? row.request : row.response
    Object.assign(target, { [field]: value })
    rejects(wrap([entry(), row]), code, 2)
  })
  it('rejects nonfinite JSON numeric values and missing required fields', () => {
    rejects(wrap([entry()]).replace('"time":1.25', '"time":1e999'), 'time', 1)
    for (const [field, code] of [['url', 'url'], ['method', 'method'], ['status', 'status'], ['bodySize', 'size'], ['time', 'time']]) {
      const row = entry()
      const target = (field === 'time' ? row : ['url', 'method'].includes(field) ? row.request : row.response) as Record<string, unknown>
      delete target[field]; rejects(wrap([row]), code, 1)
    }
  })
})
