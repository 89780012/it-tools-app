import { describe, expect, it } from 'vitest'
import { analyzeSpfRecord, SpfRecordError, SPF_EXAMPLE } from '../spf-record-analyzer'

describe('analyzeSpfRecord', () => {
  it('parses mechanisms, qualifiers, modifiers, CIDR forms and macro domain-specs', () => {
    const result = analyzeSpfRecord(
      'v=spf1 a:mail.example.com/24//64 ip4:192.0.2.0/24 ip6:2001:db8::/32 include:%{d}.example.net exists:%{i}.checks.example ptr mx redirect=policy.example.net exp=exp.example.net foo=bar',
    )

    expect(result.mechanisms.map(item => item.mechanism)).toEqual(['a', 'ip4', 'ip6', 'include', 'exists', 'ptr', 'mx'])
    expect(result.mechanisms[0]).toMatchObject({ argument: 'mail.example.com', dnsLookupCost: 1 })
    expect(result.mechanisms[1]).toMatchObject({ argument: '192.0.2.0/24', dnsLookupCost: 0 })
    expect(result.mechanisms[2]).toMatchObject({ argument: '2001:db8::/32', dnsLookupCost: 0 })
    expect(result.modifiers.map(item => item.modifier)).toEqual(['redirect', 'exp', 'foo'])
    expect(result.directDnsLookupTerms).toBe(6)
    expect(result.warnings).toContain('deprecatedPtr')
    expect(result.record).toContain('v=spf1 a:mail.example.com/24//64')
  })

  it('counts direct lookup terms, recognizes qualifiers, and reports policy warnings', () => {
    const result = analyzeSpfRecord(`v=spf1 ${Array.from({ length: 10 }, (_, index) => `a:mx${index}.example.net`).join(' ')} ?all`)

    expect(result.directDnsLookupTerms).toBe(10)
    expect(result.mechanisms.at(-1)).toMatchObject({ qualifier: '?', mechanism: 'all' })
    expect(result.warnings).toContain('permissiveAll')
    expect(result.warnings).not.toContain('lookupLimit')

    const overLimit = analyzeSpfRecord(`v=spf1 ${Array.from({ length: 11 }, (_, index) => `mx:mx${index}.example.net`).join(' ')} -all`)
    expect(overLimit.directDnsLookupTerms).toBe(11)
    expect(overLimit.warnings).toContain('lookupLimit')

    const misplacedAll = analyzeSpfRecord('v=spf1 all -all a')
    expect(misplacedAll.warnings).toEqual(['allNotLast', 'multipleAll', 'permissiveAll'])
    expect(analyzeSpfRecord('v=spf1 ip4:192.0.2.1').warnings).toContain('missingFallback')
  })

  it('accepts the example record and all valid dual-CIDR suffix combinations', () => {
    expect(analyzeSpfRecord(SPF_EXAMPLE).directDnsLookupTerms).toBe(1)
    expect(analyzeSpfRecord('v=spf1 a/24//64 -all').mechanisms[0].argument).toBe('')
    expect(analyzeSpfRecord('v=spf1 mx//64 -all').mechanisms[0].argument).toBe('')
    expect(analyzeSpfRecord('v=spf1 a/0 -all').mechanisms[0].argument).toBe('')
    expect(analyzeSpfRecord('v=spf1 ip4:192.0.2.1/024 -all').mechanisms[0].argument).toBe('192.0.2.1/024')
  })

  it.each([
    ['', 'required'],
    ['v=spf2 -all', 'version'],
    ['v=spf1 include -all', 'syntax'],
    ['v=spf1 include: -all', 'domain'],
    ['v=spf1 a:bad..example -all', 'domain'],
    ['v=spf1 ip4:256.0.0.1 -all', 'ip4'],
    ['v=spf1 ip4:192.0.2.01 -all', 'ip4'],
    ['v=spf1 ip6:2001:db8::/129 -all', 'cidr'],
    ['v=spf1 a/33 -all', 'cidr'],
    ['v=spf1 aexample.org -all', 'syntax'],
    ['v=spf1 redirect=one.example redirect=two.example', 'duplicateModifier'],
    ['v=spf1 tracking=one tracking=two', 'duplicateModifier'],
    ['v=spf1 -all\ninclude:example.net', 'lineBreak'],
    ['v=spf1 mystery -all', 'syntax'],
  ] as const)('rejects invalid input %j', (input, code) => {
    expect(() => analyzeSpfRecord(input)).toThrowError(SpfRecordError)
    try {
      analyzeSpfRecord(input)
    } catch (error) {
      expect(error).toMatchObject({ code })
    }
  })

  it('enforces character and term limits at their boundaries', () => {
    const maxLengthInput = `v=spf1 -all${' '.repeat(4096 - 'v=spf1 -all'.length)}`
    expect(analyzeSpfRecord(maxLengthInput).mechanisms).toHaveLength(1)
    expect(() => analyzeSpfRecord(`v=spf1 ${' '.repeat(4090)}`)).toThrowError(SpfRecordError)
    expect(() => analyzeSpfRecord(`v=spf1 ${Array.from({ length: 101 }, () => 'all').join(' ')}`))
      .toThrowError(expect.objectContaining({ code: 'termLimit' }))
    expect(analyzeSpfRecord(`v=spf1 ${Array.from({ length: 100 }, (_, index) => `ip4:192.0.2.${index}`).join(' ')}`).mechanisms)
      .toHaveLength(100)
  })
})
