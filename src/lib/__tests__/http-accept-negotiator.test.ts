import { describe, expect, it } from 'vitest'
import { acceptExample, acceptLimits, negotiateAccept } from '../http-accept-negotiator'

function report(header: string, offers: string) {
  const result = negotiateAccept(header, offers)
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return result.report
}

describe('HTTP Accept negotiation', () => {
  it('explains the example with exact, type wildcard and global wildcard matches', () => {
    expect(report(acceptExample.header, acceptExample.offers)).toEqual({
      accept: acceptExample.header,
      preferredLine: 3,
      offers: [
        { line: 1, mediaType: 'text/html; charset=utf-8', matchedRange: 'text/html', quality: 0 },
        { line: 2, mediaType: 'text/plain; charset=utf-8', matchedRange: 'text/*', quality: 0.7 },
        { line: 3, mediaType: 'application/json', matchedRange: 'application/json', quality: 0.9 },
        { line: 4, mediaType: 'image/png', matchedRange: '*/*', quality: 0.1 },
      ],
    })
  })

  it('applies precedence, parameter matching and default weights to the RFC 9110 example', () => {
    const header = 'text/*;q=0.3, text/plain;q=0.7, text/plain;format=flowed, text/plain;format=fixed;q=0.4, */*;q=0.5'
    const offers = 'text/plain;format=flowed\ntext/plain\ntext/html\nimage/jpeg\ntext/plain;format=fixed\ntext/html;level=3'
    const result = report(header, offers)
    expect(result.offers.map(({ quality }) => quality)).toEqual([1, 0.7, 0.3, 0.5, 0.4, 0.3])
    expect(result.preferredLine).toBe(1)
  })

  it('handles quoted delimiters and pairs, type and charset casing, and case-sensitive parameter values', () => {
    const header = String.raw` aCcEpT: Text/HTML; note="a;,b\"c\\d"; CHARSET="Utf-8"; Q=0.12, text/html; q=0.2`
    const offers = String.raw`Content-Type: TEXT/HTML; CHARSET=UTF-8; note="a;,b\"c\\d";other=x` + '\r\n'
      + String.raw`text/html; note="A;,b\"c\\d"; charset=utf-8`
    const result = report(header, offers)
    expect(result.offers.map(({ quality }) => quality)).toEqual([0.12, 0.2])
    expect(result.offers[0].matchedRange).toBe(String.raw`text/html; note="a;,b\"c\\d"; charset=Utf-8`)
    expect(result.preferredLine).toBe(2)
  })

  it('uses header order to resolve equally specific ranges and offer order to resolve equal quality', () => {
    const result = report('text/*;q=1, text/plain;a=x;q=0.5, text/plain;b=x;q=0.9, image/png;q=0.5',
      '\nimage/png\r\n\t\r\ntext/plain;a=x;b=x\ntext/html')
    expect(result.offers.map(({ line, quality }) => [line, quality])).toEqual([[2, 0.5], [4, 0.5], [5, 1]])
    expect(result.preferredLine).toBe(5)
    expect(report('image/png, text/plain', 'text/plain\nimage/png').preferredLine).toBe(1)
    expect(report('text/plain;q=0.5, TEXT/PLAIN;q=1', 'text/plain').offers[0].quality).toBe(0.5)
  })

  it('distinguishes absence, a present empty header, no match, and explicit exclusion', () => {
    const offers = 'text/html\nimage/png'
    expect(report(' \t ', offers)).toMatchObject({ accept: null, preferredLine: 1 })
    expect(report('', offers).offers.map(({ quality }) => quality)).toEqual([1, 1])
    for (const header of ['Accept:', 'Accept:  , ,,', 'application/json']) {
      expect(report(header, offers).preferredLine).toBeNull()
      expect(report(header, offers).offers[0]).toMatchObject({ matchedRange: null, quality: null })
    }
    const none = report('text/html;q=0.', offers)
    expect(none.preferredLine).toBeNull()
    expect(none.offers.map(({ quality }) => quality)).toEqual([0, null])
    expect(report('text/html;q=1.', offers).preferredLine).toBe(1)
  })

  it('ignores empty list members, preserves embedded asterisks as literal tokens, and matches all parameters', () => {
    const result = report(',application/*+json,,application/*;a=b;empty="";q=0.1,',
      'application/problem+json;empty=""\napplication/problem+json;empty="";a=b\napplication/*+json')
    expect(result.offers.map(({ quality }) => quality)).toEqual([null, 0.1, 1])
  })

  it.each(['0.1234', '.5', '1.001', '2', '01', '-0.5', '"0.5"', '', '0.5;q=0.5', '0.5;ext=x'])(
    'rejects an invalid or misplaced weight %j', weight => {
      expect(negotiateAccept(`text/plain, text/html;q=${weight}`, 'text/plain'))
        .toEqual({ ok: false, error: { field: 'header', code: 'weight', position: 2 } })
    },
  )

  it.each(['*/html', 'text/ html', 'text/html;note="unterminated', 'text/html;p=a;P=b', 'Accept : text/html', 'x=y'])(
    'rejects malformed media ranges %j', value => {
      expect(negotiateAccept(value, 'text/plain'))
        .toEqual({ ok: false, error: { field: 'header', code: 'rangeSyntax', position: 1 } })
    },
  )

  it.each(['text/html\nimage/png', 'text/html\r', 'text/html;p="é"', 'text/html\0'])(
    'rejects multiline or out-of-profile header data %j', value => {
      expect(negotiateAccept(value, 'text/plain')).toEqual({ ok: false, error: { field: 'header', code: 'headerFormat' } })
    },
  )

  it.each(['text/*', 'not a media type', 'text/html, text/plain', 'text/html;bad=', 'text/html\r', 'text/html;p="中"'])(
    'rejects invalid offers after a blank line and reports the original line %j', offer => {
      expect(negotiateAccept('text/html', `text/html\n\n${offer}`))
        .toEqual({ ok: false, error: { field: 'offers', code: 'offerSyntax', position: 3 } })
    },
  )

  it('enforces exact input and list limits and requires at least one server offer', () => {
    const limit = acceptLimits.characters
    expect(negotiateAccept('a/' + 'b'.repeat(limit - 2), 'a/b').ok).toBe(true)
    expect(negotiateAccept('', 'a/' + 'b'.repeat(limit - 2)).ok).toBe(true)
    expect(negotiateAccept(' '.repeat(limit + 1), 'a/b')).toMatchObject({ error: { field: 'header', code: 'length' } })
    expect(negotiateAccept('', ' '.repeat(limit + 1))).toMatchObject({ error: { field: 'offers', code: 'length' } })
    expect(negotiateAccept('', '\t\n')).toMatchObject({ error: { field: 'offers', code: 'offersRequired' } })

    const ranges = Array.from({ length: acceptLimits.ranges }, (_, i) => `a/b${i}`).join(',')
    const offers = Array.from({ length: acceptLimits.offers }, (_, i) => `a/b${i}`).join('\n')
    expect(report(ranges, offers).offers).toHaveLength(acceptLimits.offers)
    expect(negotiateAccept(ranges + ',a/b', offers)).toMatchObject({ error: { code: 'rangeLimit' } })
    expect(negotiateAccept(ranges, offers + '\na/b')).toMatchObject({ error: { code: 'offerLimit' } })
  })
})
