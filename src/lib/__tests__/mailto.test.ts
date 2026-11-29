import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { buildMailto, MailtoError, mailtoLimits, type MailtoField, type MailtoInput } from '../mailto'

const input: MailtoInput = { to: 'a@example.com', cc: '', bcc: '', subject: '', body: '' }
const build = (patch: Partial<MailtoInput> = {}, text = 'Compose email') => buildMailto({ ...input, ...patch }, text)
function failure(patch: Partial<MailtoInput>, code: MailtoError['code'], field: MailtoField) {
  try { build(patch); expect.fail('Expected validation failure') }
  catch (error) { expect(error).toBeInstanceOf(MailtoError); expect(error).toMatchObject({ code, field }) }
}

describe('RFC 6068 mailto builder', () => {
  it('builds a minimal link without a query', () => {
    expect(build()).toEqual({ uri: 'mailto:a@example.com', html: '<a href="mailto:a@example.com">Compose email</a>', recipientCount: 1, bytes: 20 })
  })
  it('normalizes domains and outer ASCII whitespace, retaining order, case and duplicates', () => {
    expect(build({ to: '\tAlice+news@EXAMPLE.COM , Alice+news@example.com\t' }).uri)
      .toBe('mailto:Alice%2Bnews@example.com,Alice%2Bnews@example.com')
  })
  it('encodes all reserved local-part characters without introducing a query or fragment', () => {
    const address = "a!#$%&'*+-/=?^_`{|}~@example.com"
    const uri = build({ to: address }).uri, parsed = new URL(uri)
    expect(parsed.search).toBe('')
    expect(parsed.hash).toBe('')
    expect(decodeURIComponent(parsed.pathname)).toBe(address)
    expect(uri).toContain('%3F')
    expect(uri).toContain('%23')
    expect(uri).toContain('%25')
  })
  it('builds CC/BCC, UTF-8 subject and canonical body line endings', () => {
    const result = build({ cc: 'a+tag@EXAMPLE.ORG, B@example.net', bcc: 'hidden@example.org', subject: '计划 & café + 😀', body: 'a\nb\rc\r\nd\t' })
    const query = new URL(result.uri).searchParams
    expect(query.get('cc')).toBe('a+tag@example.org,B@example.net')
    expect(query.get('bcc')).toBe('hidden@example.org')
    expect(query.get('subject')).toBe('计划 & café + 😀')
    expect(query.get('body')).toBe('a\r\nb\r\nc\r\nd\t')
    expect(result.recipientCount).toBe(4)
    expect(result.bytes).toBe(new TextEncoder().encode(result.uri).length)
    expect(result.uri).not.toContain('+')
  })
  it.each(['cc', 'bcc'] as const)('allows %s as the only recipient field', field => {
    const result = build({ to: '', [field]: 'a@intranet' })
    expect(result.uri).toBe(`mailto:?${field}=a%40intranet`)
  })
  it('does not treat percent-encoded text as header syntax', () => {
    const result = build({ subject: '%0D%0ABcc: injected@example.org&bcc=evil@example.org', body: '%0A' })
    const query = new URL(result.uri).searchParams
    expect(query.get('bcc')).toBeNull()
    expect(query.get('subject')).toBe('%0D%0ABcc: injected@example.org&bcc=evil@example.org')
    expect(query.get('body')).toBe('%0A')
  })
  it('escapes HTML independently and preserves href and link text after HTML parsing', () => {
    const text = '<img src=x onerror="alert(1)"> & \'click\''
    const result = build({ subject: 'one & two', body: '<script>alert(1)</script>' }, text)
    const container = document.createElement('div')
    container.innerHTML = result.html
    expect(container.querySelectorAll('*')).toHaveLength(1)
    expect(container.firstElementChild?.tagName).toBe('A')
    expect(container.firstElementChild?.getAttribute('href')).toBe(result.uri)
    expect(container.textContent).toBe(text)
    expect(result.html).toContain('&amp;body=')
  })
  it('requires a recipient, including when only a message is provided', () => failure({ to: ' \t', subject: 'hello' }, 'required', 'to'))
  it.each([
    'a@example.com,', ',a@example.com', 'a@example.com,,b@example.org', 'Alice <a@example.com>',
    '"a"@example.com', 'a..b@example.com', '.a@example.com', 'a.@example.com',
    'a@example.com;b@example.org', 'a@[127.0.0.1]', 'a@-example.com', 'a@example-.com',
    'a@example..com', 'a@example.com.', 'a@', 'a@@example.com', 'a b@example.com', '用户@example.com',
    'a@例子.中国', 'a@exa_mple.com', 'a\u00a0@example.com',
  ])('rejects unsupported or invalid address %s', address => failure({ to: address }, 'address', 'to'))
  it('links CC and BCC validation errors to the correct field', () => {
    failure({ cc: 'bad' }, 'address', 'cc')
    failure({ bcc: 'a@bad..domain' }, 'address', 'bcc')
  })
  it('accepts boundary lengths and rejects overflow for usernames, labels and full addresses', () => {
    const domain = ['b'.repeat(63), 'c'.repeat(63), 'd'.repeat(61)].join('.')
    const address = `${'a'.repeat(64)}@${domain}`
    expect(address.length).toBe(254)
    expect(build({ to: address }).recipientCount).toBe(1)
    failure({ to: address + 'd' }, 'address', 'to')
    failure({ to: 'a'.repeat(65) + '@example.com' }, 'address', 'to')
    failure({ to: 'a@' + 'b'.repeat(64) }, 'address', 'to')
    expect(build({ to: 'a@xn--bcher-kva.de' }).uri).toContain('xn--bcher-kva.de')
  })
  it('enforces the combined recipient count without silently deduplicating', () => {
    const hundred = Array(100).fill('a@b').join(',')
    expect(build({ to: hundred }).recipientCount).toBe(100)
    failure({ to: hundred, cc: 'c@d' }, 'count', 'cc')
    failure({ to: Array(101).fill('a@b').join(',') }, 'count', 'to')
  })
  it.each(Object.keys(mailtoLimits) as MailtoField[])('enforces the %s size limit before processing', field => {
    const limit = mailtoLimits[field]
    const value = ['to', 'cc', 'bcc'].includes(field) ? 'a@b' + ' '.repeat(limit - 3) : 'x'.repeat(limit)
    expect(() => build({ [field]: value })).not.toThrow()
    failure({ [field]: value + 'x' }, 'limit', field)
  })
  it.each(['to', 'cc', 'bcc', 'subject'] as MailtoField[])('rejects CR/LF injection in %s', field => {
    failure({ [field]: 'a@example.com\r\nBcc:evil@example.com' }, 'control', field)
  })
  it.each(['\x00', '\x01', '\x0b', '\x0c', '\x1f', '\x7f'])('rejects a disallowed body control %j', value => failure({ body: value }, 'control', 'body'))
  it('rejects subject tabs but allows address padding tabs and body tabs', () => {
    failure({ subject: 'a\tb' }, 'control', 'subject')
    expect(new URL(build({ to: '\ta@b\t', body: '\t' }).uri).searchParams.get('body')).toBe('\t')
  })
  it.each(['\ud800', '\udfff'])('reports malformed Unicode %j', value => failure({ body: value }, 'unicode', 'body'))
  it('round-trips Unicode and reserved characters through an independent URL parser', () => {
    const text = fc.array(fc.constantFrom('a', ' ', 'é', '中', '😀', '&', '?', '#', '+', '%', '=', '"', "'"), { maxLength: 80 }).map(parts => parts.join(''))
    fc.assert(fc.property(text, text, (subject, body) => {
      const result = build({ subject, body })
      const query = new URL(result.uri).searchParams
      expect(query.get('subject') ?? '').toBe(subject)
      expect(query.get('body') ?? '').toBe(body)
      expect([...query.keys()].every(key => ['subject', 'body'].includes(key))).toBe(true)
      expect(result.uri).toMatch(/^[\x21-\x7E]+$/)
    }), { numRuns: 200 })
  })
})
