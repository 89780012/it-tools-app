import { describe, expect, it } from 'vitest'
import { emptyVCard, generateVCard, vcardLimits } from '../vcard-generator'

describe('vCard 4.0 generation', () => {
  it('writes a single minimal contact with CRLF and the required properties', () => {
    expect(generateVCard({ ...emptyVCard, displayName: '  Help Desk  ' })).toEqual({
      ok: true, value: 'BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Help Desk\r\nEND:VCARD\r\n',
    })
  })

  it('writes names in vCard component order and escapes text independently of URI values', () => {
    expect(generateVCard({
      displayName: 'Ada, Lovelace', givenName: 'Ada', familyName: 'King; Lovelace',
      organization: 'Research; Lab', title: 'Lead\\Editor', email: ' Ada+contact@EXAMPLE.COM ',
      phone: '+44 (0)20 7946 0958; ext 3', website: 'https://example.com/a,b?x=1;y=2',
      note: ' Line one\r\nLine two\rLast line\nEND:VCARD ',
    })).toEqual({
      ok: true,
      value: [
        'BEGIN:VCARD', 'VERSION:4.0', 'FN:Ada\\, Lovelace', 'N:King\\; Lovelace;Ada;;;',
        'ORG:Research\\; Lab', 'TITLE:Lead\\\\Editor', 'EMAIL:Ada+contact@example.com',
        'TEL;VALUE=text:+44 (0)20 7946 0958\\; ext 3', 'URL:https://example.com/a,b?x=1;y=2',
        'NOTE: Line one\\nLine two\\nLast line\\nEND:VCARD ', 'END:VCARD', '',
      ].join('\r\n'),
    })
  })

  it('accepts a single name component, a non-ASCII phone digit and an international website', () => {
    const result = generateVCard({
      ...emptyVCard, displayName: '山田', familyName: '山田', phone: '内線 ٣', website: 'https://bücher.example/本',
    })
    expect(result).toMatchObject({ ok: true })
    if (result.ok) {
      expect(result.value).toContain('N:山田;;;;\r\n')
      expect(result.value).toContain('TEL;VALUE=text:内線 ٣\r\n')
      expect(result.value).toContain('URL:https://xn--bcher-kva.example/%E6%9C%AC\r\n')
    }
  })

  it('normalizes website data to URI syntax while retaining IPv6 host brackets', () => {
    expect(generateVCard({ ...emptyVCard, displayName: 'Ada', website: 'http://[::1]/a[b]?x=[]#part#2' }))
      .toMatchObject({ value: expect.stringContaining('URL:http://[::1]/a%5Bb%5D?x=%5B%5D#part%232\r\n') })
  })

  it('counts UTF-8 bytes, including continuation whitespace, without splitting a code point', () => {
    const name = 'a'.repeat(71) + '🌿' + '界'.repeat(24) + 'Z'.repeat(5)
    const result = generateVCard({ ...emptyVCard, displayName: name })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const lines = result.value.split('\r\n')
    expect(lines.slice(2, 5)).toEqual([
      'FN:' + 'a'.repeat(71),
      ' 🌿' + '界'.repeat(23),
      ' 界ZZZZZ',
    ])
    expect(Math.max(...lines.map(line => new TextEncoder().encode(line).length))).toBeLessThanOrEqual(75)
    expect(result.value.replace(/\r\n /g, '')).toContain(`FN:${name}\r\n`)
    const exact = generateVCard({ ...emptyVCard, displayName: 'a'.repeat(72) })
    expect(exact).toMatchObject({ value: expect.stringContaining(`FN:${'a'.repeat(72)}\r\nEND:VCARD`) })
  })

  it('reports the required name and enforces the note length boundary', () => {
    expect(generateVCard({ ...emptyVCard, displayName: ' \t ' })).toEqual({
      ok: false, error: { field: 'displayName', code: 'required' },
    })
    const data = { ...emptyVCard, displayName: 'Ada', note: '🌿'.repeat(vcardLimits.note / 2) }
    expect(generateVCard(data).ok).toBe(true)
    expect(generateVCard({ ...data, note: data.note + 'a' })).toEqual({
      ok: false, error: { field: 'note', code: 'length', limit: vcardLimits.note },
    })
  })

  it.each([
    ['organization', 'Org\r\nURL:https://example.com', 'invalidText'],
    ['note', 'control\u0000', 'invalidText'],
    ['note', 'surrogate\uD800', 'invalidText'],
    ['email', 'Ada <ada@example.com>', 'email'],
    ['email', 'ada@example.com,grace@example.com', 'email'],
    ['email', 'a..b@example.com', 'email'],
    ['phone', 'extension only', 'phone'],
    ['website', 'example.com/path', 'website'],
    ['website', 'javascript:alert(1)', 'website'],
    ['website', 'https://user:pass@example.com', 'website'],
    ['website', 'https://@example.com', 'website'],
    ['website', 'https:///example.com', 'website'],
    ['website', 'https://example.com/bad%2', 'website'],
    ['website', 'https://example.com/contains space', 'website'],
  ])('rejects invalid %s input %j', (field, value, code) => {
    expect(generateVCard({ ...emptyVCard, displayName: 'Ada', [field]: value })).toEqual({
      ok: false, error: { field, code },
    })
  })
})
