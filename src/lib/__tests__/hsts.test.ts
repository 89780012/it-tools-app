import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { analyzeHsts, HstsError } from '../hsts'

function rejects(source: string, code: HstsError['code']) {
  try { analyzeHsts(source); throw new Error('Expected rejection') }
  catch (error) { expect(error).toBeInstanceOf(HstsError); expect((error as HstsError).code).toBe(code) }
}

describe('Strict-Transport-Security field values', () => {
  it('evaluates the standard preload header and exact duration', () => {
    expect(analyzeHsts('max-age=31536000; includeSubDomains; preload')).toMatchObject({
      seconds: '31536000', enabled: true, includeSubDomains: true, preload: true,
      minimumAge: true, preloadDirectives: true,
      duration: { days: '365', hours: '0', minutes: '0', seconds: '0' },
      extensions: [{ name: 'preload', value: null }],
    })
  })
  it('normalizes case, quoted decimals, spaces, leading zeroes and empty members', () => {
    expect(analyzeHsts(' ; ;\tPRELOAD ; MAX-AGE = "00031536000" ; Includesubdomains; ;\t').normalized)
      .toBe('preload; max-age=31536000; includeSubDomains')
  })
  it('handles a zero policy without claiming preload readiness', () => {
    expect(analyzeHsts('max-age=000; includeSubDomains; preload')).toMatchObject({
      normalized: 'max-age=0; includeSubDomains; preload', enabled: false, minimumAge: false,
      includeSubDomains: true, preloadDirectives: false, duration: { days: '0', hours: '0', minutes: '0', seconds: '0' },
    })
  })
  it.each([
    ['max-age=31536000', true, false, false, false],
    ['max-age=31535999; includeSubDomains; preload', false, true, true, false],
    ['max-age=31536000; includeSubDomains', true, true, false, false],
    ['max-age=31536000; preload', true, false, true, false],
    ['max-age=31536000; includeSubDomains; preload=1', true, true, false, false],
    ['max-age=31536000; includeSubDomains; preload=""', true, true, false, false],
  ])('checks three header conditions independently: %s', (source, minimumAge, includeSubDomains, preload, preloadDirectives) => {
    expect(analyzeHsts(source as string)).toMatchObject({ minimumAge, includeSubDomains, preload, preloadDirectives })
  })
  it('retains unknown directives and semicolons/commas inside quoted values', () => {
    const result = analyzeHsts('max-age=90061; example="a;b,c=1"; empty=""; bare; escaped="a\\\"b\\\\c"')
    expect(result.duration).toEqual({ days: '1', hours: '1', minutes: '1', seconds: '1' })
    expect(result.extensions).toEqual([
      { name: 'example', value: 'a;b,c=1' }, { name: 'empty', value: '' },
      { name: 'bare', value: null }, { name: 'escaped', value: 'a"b\\c' },
    ])
    expect(analyzeHsts(result.normalized)).toEqual(result)
  })
  it('unescapes quoted-pairs before interpreting max-age', () => {
    expect(analyzeHsts('max-age="\\1\\2"').seconds).toBe('12')
  })
  it.each(['', ' \t '])('requires nonempty input %j', source => rejects(source, 'required'))
  it.each([';', ';; ;', 'preload', 'max-age', 'max-age=""', 'max-age=-1', 'max-age=+1', 'max-age=1.5', 'max-age=1e3', 'max-age=" 1"'])('requires unsigned integer seconds: %s', source => rejects(source, 'maxAge'))
  it.each(['max-age=1; MAX-AGE=2', 'max-age=1; includeSubDomains; INCLUDESUBDOMAINS', 'max-age=1; x=a; X=a', 'max-age=1; preload; Preload'])('rejects duplicate names including extensions: %s', source => rejects(source, 'duplicate'))
  it.each(['max-age=1; includeSubDomains=1', 'max-age=1; includeSubDomains=""'])('rejects valued includeSubDomains: %s', source => rejects(source, 'subdomains'))
  it.each([
    'Strict-Transport-Security: max-age=1', 'max-age=1, max-age=2', 'max-age=1\r\npreload',
    'max-age=1\n', 'max-age=1\0', 'max-age=1\v', 'max-age=１', 'max-age=١',
    'max-age=1; x="é"', 'max-age=1; x="a\x7fb"', 'max-age="1',
    'max-age=1; x="a\\', 'max-age=1; x=', 'max-age=1; =x',
    'max-age=1; x="ok"bad', 'max-age=1 preload', 'max-age=1; x=a/b',
  ])('rejects unsupported syntax %j', source => rejects(source, 'syntax'))
  it('bounds input before parsing and accepts the exact limit', () => {
    const source = 'max-age=1; x=' + 'a'.repeat(8192 - 'max-age=1; x='.length)
    expect(analyzeHsts(source).extensions[0].value).toHaveLength(8192 - 'max-age=1; x='.length)
    rejects(source + 'a', 'limit')
  })
  it('allows 50 directives and rejects 51', () => {
    const source = 'max-age=1;' + Array.from({ length: 49 }, (_, i) => `x${i}`).join(';')
    expect(analyzeHsts(source).directives).toHaveLength(50)
    rejects(source + ';extra', 'limit')
  })
  it('preserves 100-digit seconds without floating-point overflow', () => {
    const seconds = '9'.repeat(100), result = analyzeHsts(`max-age=${seconds}`)
    expect(result.seconds).toBe(seconds)
    const d = result.duration
    expect(BigInt(d.days) * 86400n + BigInt(d.hours) * 3600n + BigInt(d.minutes) * 60n + BigInt(d.seconds)).toBe(BigInt(seconds))
    rejects(`max-age=${seconds}0`, 'limit')
    rejects('max-age=' + '0'.repeat(101), 'limit')
  })
  it('round-trips arbitrary ASCII quoted extension values and exact durations', () => {
    fc.assert(fc.property(
      fc.bigInt({ min: 0n, max: 10n ** 50n }),
      fc.array(fc.integer({ min: 32, max: 126 }), { maxLength: 200 }).map(codes => String.fromCharCode(...codes)),
      (seconds, value) => {
        const quoted = '"' + value.replace(/["\\]/g, '\\$&') + '"'
        const result = analyzeHsts(`max-age=${seconds}; x=${quoted}`)
        expect(result.extensions).toEqual([{ name: 'x', value }])
        expect(analyzeHsts(result.normalized)).toEqual(result)
        const d = result.duration
        expect(BigInt(d.days) * 86400n + BigInt(d.hours) * 3600n + BigInt(d.minutes) * 60n + BigInt(d.seconds)).toBe(seconds)
      },
    ), { numRuns: 200 })
  })
})
