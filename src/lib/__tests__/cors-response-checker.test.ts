import { describe, expect, it } from 'vitest'
import { checkCorsResponse, corsExample, corsRequestFieldLimit, type CorsInput } from '../cors-response-checker'
import { HTTP_HEADERS_MAX_INPUT } from '../http-headers'

const actual: CorsInput = {
  ...corsExample, type: 'actual', credentials: false, response: 'Access-Control-Allow-Origin: *',
}

function run(input: CorsInput) {
  const result = checkCorsResponse(input)
  if (!result.ok) throw new Error(`Unexpected input error: ${result.issue.code}`)
  return result.report
}

describe('CORS response checker', () => {
  it('reports the result of all five checks for the credentialed preflight example', () => {
    expect(run(corsExample)).toEqual({
      origin: 'https://app.example',
      type: 'preflight',
      credentials: true,
      status: 204,
      preflight: { method: 'PATCH', requestHeaders: ['authorization', 'content-type'] },
      passed: true,
      checks: [
        { code: 'statusAllowed', passed: true },
        { code: 'originAllowed', passed: true },
        { code: 'credentialsAllowed', passed: true },
        { code: 'methodAllowed', passed: true },
        { code: 'headersAllowed', passed: true },
      ],
    })
  })

  it('checks origin alone for a noncredentialed actual response, regardless of status', () => {
    const response = 'HTTP/1.1 500 Internal Server Error\r\naccess-control-allow-origin: \t* \r\n'
      + 'Access-Control-Allow-Methods: invalid method list\r\nAccess-Control-Allow-Credentials: TRUE\r\n'
    expect(run({ ...actual, response })).toMatchObject({
      type: 'actual', passed: true, status: 500, checks: [{ code: 'originAllowed', passed: true }],
    })
    expect(run(actual)).not.toHaveProperty('preflight')
    expect(run(actual).status).toBeNull()
  })

  it('matches serialized origins exactly, including the port and literal null', () => {
    const origin = 'https://[2001:db8::1]:8080'
    expect(run({ ...actual, origin, response: `Access-Control-Allow-Origin: ${origin}` }).passed).toBe(true)
    expect(run({ ...actual, origin, response: 'Access-Control-Allow-Origin: https://[2001:db8::1]' }).passed).toBe(false)
    expect(run({ ...actual, origin: 'null', response: 'Access-Control-Allow-Origin: null' }).passed).toBe(true)
    expect(run({ ...actual, origin: 'null', response: 'Access-Control-Allow-Origin: "null"' }).passed).toBe(false)
  })

  it.each([
    ['Date: Mon, 28 Dec 2026 01:00:00 GMT', 'originMissing'],
    ['Access-Control-Allow-Origin: https://app.example/', 'originMismatch'],
    ['Access-Control-Allow-Origin: https://APP.example', 'originMismatch'],
    ['Access-Control-Allow-Origin:', 'originMismatch'],
    ['Access-Control-Allow-Origin: https://app.example, https://second.example', 'originMultiple'],
    ['Access-Control-Allow-Origin: https://app.example\naccess-control-allow-origin: https://app.example', 'originMultiple'],
  ])('rejects a nonmatching or ambiguous origin from %s', (response, code) => {
    expect(run({ ...actual, response })).toMatchObject({ passed: false, checks: [{ code, passed: false }] })
  })

  it('requires an explicit origin in include mode even if the credential header is present', () => {
    const response = 'Access-Control-Allow-Origin: *\nAccess-Control-Allow-Credentials: true'
    expect(run({ ...actual, credentials: true, response })).toMatchObject({
      passed: false,
      checks: [{ code: 'originWildcard', passed: false }, { code: 'credentialsAllowed', passed: true }],
    })
  })

  it.each(['', 'true, true', 'True', 'TRUE', 'false', 'true\nAccess-Control-Allow-Credentials: true'])(
    'requires a single exact true credential value and rejects %j',
    value => {
      const response = `Access-Control-Allow-Origin: ${actual.origin}\nAccess-Control-Allow-Credentials: ${value}`
      expect(run({ ...actual, credentials: true, response })).toMatchObject({
        passed: false, checks: [{ code: 'originAllowed', passed: true }, { code: 'credentialsDenied', passed: false }],
      })
    },
  )

  it.each([[199, false], [200, true], [299, true], [300, false], [304, false]])(
    'checks HTTP status %i for preflight',
    (status, passed) => expect(run({ ...corsExample, response: corsExample.response.replace('204', String(status)) }).passed).toBe(passed),
  )

  it('handles repeated response lists, case-insensitive header names and case-sensitive methods', () => {
    const response = 'HTTP/3 204\nAccess-Control-Allow-Origin: *\nAccess-Control-Allow-Methods: DELETE\n'
      + 'access-control-allow-methods: , PATCH, \nAccess-Control-Allow-Headers: x-id\n'
      + 'Access-Control-Allow-Headers: AUTHORIZATION'
    const input = { ...corsExample, credentials: false, requestHeaders: 'Authorization, X-ID, x-id', response }
    expect(run(input)).toMatchObject({ passed: true, preflight: { requestHeaders: ['authorization', 'x-id'] } })
    expect(run({ ...input, method: 'patch' }).checks).toContainEqual({ code: 'methodDenied', passed: false })
    const invalidLists = response.replace('DELETE', 'DELETE PATCH').replace('x-id', 'x-id: value')
    expect(run({ ...input, response: invalidLists }).checks).toEqual(expect.arrayContaining([
      { code: 'methodListInvalid', passed: false }, { code: 'headerListInvalid', passed: false },
    ]))
  })

  it('accepts a safelisted method when there is no allow-methods field', () => {
    const input = { ...corsExample, requestHeaders: '', credentials: false, response: `HTTP/2 204\n${actual.response}` }
    expect(run({ ...input, method: 'POST' }).passed).toBe(true)
    expect(run(input).checks).toContainEqual({ code: 'methodDenied', passed: false })
    expect(run({ ...input, method: 'GET', requestHeaders: 'content-type' }).checks).toContainEqual({
      code: 'headersDenied', passed: false, names: ['content-type'],
    })
  })

  it('applies preflight wildcards without credentials and requires explicit authorization', () => {
    const response = `HTTP/2 204\nAccess-Control-Allow-Origin: ${corsExample.origin}\nAccess-Control-Allow-Credentials: true\n`
      + 'Access-Control-Allow-Methods: *\nAccess-Control-Allow-Headers: *'
    const input = { ...corsExample, credentials: false, response }
    expect(run(input).checks).toContainEqual({ code: 'headersDenied', passed: false, names: ['authorization'] })
    const allowed = { ...input, response: response.replace('Headers: *', 'Headers: *, Authorization') }
    expect(run(allowed).passed).toBe(true)
    expect(run({ ...allowed, credentials: true }).checks).toEqual(expect.arrayContaining([
      { code: 'methodDenied', passed: false },
      { code: 'headersDenied', passed: false, names: ['content-type'] },
    ]))
  })

  it.each(['', 'https://app.example/', 'https://app.example:443', 'ftp://app.example', 'https://user@app.example', 'https://app.example?q=1'])(
    'reports an invalid Origin for %j',
    origin => expect(checkCorsResponse({ ...actual, origin })).toEqual({ ok: false, issue: { field: 'origin', code: 'origin' } }),
  )

  it('identifies malformed preflight controls and response blocks', () => {
    expect(checkCorsResponse({ ...corsExample, method: 'GET PATCH' })).toMatchObject({ ok: false, issue: { field: 'method', code: 'method' } })
    for (const requestHeaders of ['X-Trace: value', 'x-foo, x-bar', ',,']) {
      expect(checkCorsResponse({ ...corsExample, requestHeaders })).toMatchObject({
        ok: false, issue: { field: 'requestHeaders', code: 'requestHeaders' },
      })
    }
    expect(checkCorsResponse({ ...corsExample, response: actual.response })).toMatchObject({
      ok: false, issue: { field: 'response', code: 'statusLine' },
    })
    expect(checkCorsResponse({ ...actual, response: 'GET / HTTP/1.1\nOrigin: null' })).toMatchObject({
      ok: false, issue: { field: 'response', code: 'requestLine' },
    })
    expect(checkCorsResponse({ ...actual, response: 'HTTP/2 200\nInvalid header' })).toMatchObject({
      ok: false, issue: { field: 'response', code: 'headerBlock', error: { code: 'syntax', line: 2 } },
    })
  })

  it('bounds input while keeping unrelated response fields out of the report', () => {
    const method = 'A'.repeat(corsRequestFieldLimit)
    const input = { ...corsExample, credentials: false, method, requestHeaders: '', response: `HTTP/2 204\n${actual.response}\nAccess-Control-Allow-Methods: *` }
    expect(run(input).passed).toBe(true)
    expect(checkCorsResponse({ ...input, method: method + 'A' })).toMatchObject({
      ok: false, issue: { field: 'method', code: 'requestLimit' },
    })
    const prefix = `${actual.response}\nSet-Cookie: ignored=`
    const response = prefix + 'X'.repeat(HTTP_HEADERS_MAX_INPUT - prefix.length)
    expect(JSON.stringify(run({ ...actual, response }))).not.toContain('ignored')
    expect(checkCorsResponse({ ...actual, response: response + 'X' })).toMatchObject({
      ok: false, issue: { field: 'response', code: 'headerBlock', error: { code: 'inputLimit' } },
    })
  })
})
