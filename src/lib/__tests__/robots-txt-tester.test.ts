import { describe, expect, it } from 'vitest'
import { maxRobotsTxtBytes, robotsExample, testRobotsTxt, type RobotsInput } from '../robots-txt-tester'

function evaluate(input: Partial<RobotsInput> = {}) {
  const result = testRobotsTxt({ ...robotsExample, ...input })
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('robots.txt testing', () => {
  it('chooses the longer Allow over a matching Disallow and includes source line numbers', () => {
    expect(evaluate()).toMatchObject({
      decision: 'allow', reason: 'matched', group: 'wildcard', matchedRules: 2,
      path: '/draft/preview',
      rule: { directive: 'allow', pattern: '/draft/preview$', line: 3 },
    })
    expect(evaluate({ target: 'https://example.com/draft/preview?next=1#notes' })).toMatchObject({
      decision: 'disallow', path: '/draft/preview?next=1', matchedRules: 1,
      rule: { directive: 'disallow', line: 2 },
    })
  })

  it('combines repeated exact groups, without fallback even though a wildcard group matches', () => {
    const text = [
      'User-agent: *', 'Disallow: /',
      'User-agent: ExampleBot', 'User-agent: AnotherBot', 'Disallow: /docs',
      'User-Agent: EXAMPLEBOT', 'Allow: /docs/public',
    ].join('\n')
    expect(evaluate({ text, agent: 'examplebot', target: '/docs/public' })).toMatchObject({
      decision: 'allow', group: 'specific', matchedRules: 2, rule: { line: 7 },
    })
    expect(evaluate({ text, agent: 'AnotherBot', target: '/docs/public' })).toMatchObject({
      decision: 'disallow', group: 'specific', matchedRules: 1, rule: { line: 5 },
    })
    expect(evaluate({ text, target: '/other' })).toMatchObject({ decision: 'allow', reason: 'noMatch', group: 'specific' })
    expect(evaluate({ text, agent: 'examplebot-pro', target: '/other' })).toMatchObject({ decision: 'disallow', group: 'wildcard' })
  })

  it('accepts an empty group and keeps other records from terminating a group', () => {
    const text = '\uFEFFUser-agent: *\rDisallow: /\r\nUser-agent: ExampleBot\nSitemap: https://example.com/sitemap.xml\n\rDisallow: # intentionally empty\nUser-agent: MoreBot\nDisallow: /'
    expect(evaluate({ text })).toMatchObject({ decision: 'allow', group: 'specific', rule: null, warningCount: 0 })
    expect(evaluate({ text, agent: 'MoreBot' })).toMatchObject({ decision: 'disallow', rule: { line: 8 }, warningCount: 0 })
    expect(evaluate({ text: '', target: '/' })).toMatchObject({ decision: 'allow', group: 'none', reason: 'noGroup' })
    expect(evaluate({ text, target: '/robots.txt', agent: 'MoreBot' })).toMatchObject({ reason: 'robotsFile', rule: null, decision: 'allow' })
  })

  it('uses Allow for ties and treats path matching as case-sensitive', () => {
    const text = 'User-agent: *\nAllow: /News\nDisallow: /News\nDisallow: /news'
    expect(evaluate({ text, target: '/News/archive' })).toMatchObject({ rule: { line: 2 }, decision: 'allow' })
    expect(evaluate({ text, target: '/news/archive' })).toMatchObject({ rule: { line: 4 }, decision: 'disallow' })
  })

  it.each([
    ['/doc*/*report.pdf$', '/doc/report.pdf', 'disallow'],
    ['/doc*/*report.pdf$', '/docs/q4/yearly-report.pdf', 'disallow'],
    ['/doc*/*report.pdf$', '/docs/q4/yearly-report.pdf?page=1', 'allow'],
    ['/a*a$', '/a', 'allow'],
    ['/a*a$', '/aa', 'disallow'],
    ['/search?*cat=private', '/search?sort=date&cat=private#section', 'disallow'],
    ['/?$', 'https://example.com?#section', 'disallow'],
    ['/café', '/caf%C3%a9', 'disallow'],
    ['/%e2%84%aa', '/K', 'disallow'],
    ['/%62az', '/baz', 'disallow'],
    ['/a%2Fb', '/a/b', 'allow'],
    ['/a%2Fb', '/a%2fb', 'disallow'],
    ['/test-%2A-%24$', '/test-*-$', 'disallow'],
    ['/price$usd', '/price%24usd', 'disallow'],
    ['/*2F$', '/%2f', 'allow'],
    ['/page%23draft$', '/page#draft', 'allow'],
    ['/page%23draft$', '/page%23draft', 'disallow'],
  ] as const)('matches %s against %s as %s', (pattern, target, decision) => {
    expect(evaluate({ text: `User-agent: *\nDisallow: ${pattern}`, target }).decision).toBe(decision)
  })

  it('keeps valid rules when other lines are invalid and limits warning previews', () => {
    const text = [
      'Allow: /outside', 'User-agent: *', 'Sitemap: ignored', 'Allow /broken', 'Disallow: bad',
      'User-agent: ExampleBot/1.0', 'Disallow: /bad%2x', 'Allow: /bad space', 'Disallow: /valid # comment',
    ].join('\n')
    expect(evaluate({ text, target: '/valid' })).toMatchObject({
      decision: 'disallow', rule: { line: 9, pattern: '/valid' }, warningCount: 6,
      warnings: [
        { line: 1, code: 'outsideGroup' }, { line: 4, code: 'syntax' }, { line: 5, code: 'pattern' },
        { line: 6, code: 'agent' }, { line: 7, code: 'pattern' },
      ],
    })
  })

  it.each([
    [{ agent: '' }, 'agent'], [{ agent: '*' }, 'agent'], [{ agent: 'Bot/1.0' }, 'agent'],
    [{ agent: 'a'.repeat(129) }, 'agent'], [{ target: 'relative/page' }, 'target'],
    [{ target: 'ftp://example.com/page' }, 'target'], [{ target: 'https:///page' }, 'target'],
    [{ target: 'https://example.com:abc/page' }, 'target'], [{ target: '/invalid%0' }, 'target'],
    [{ target: '/bad\\path' }, 'target'], [{ target: '/bad path' }, 'target'], [{ target: '/\ud800' }, 'target'],
    [{ target: `/${'a'.repeat(4096)}` }, 'target'], [{ text: '/\ud800' }, 'encoding'],
    [{ text: 'a'.repeat(maxRobotsTxtBytes + 1) }, 'size'],
    [{ text: `#${'é'.repeat(maxRobotsTxtBytes / 2)}` }, 'size'],
  ] as const)('rejects invalid input %#', (input, error) => {
    expect(testRobotsTxt({ ...robotsExample, ...input })).toEqual({ ok: false, error })
  })

  it('accepts exact size boundaries and handles long wildcard patterns without regex backtracking', () => {
    expect(evaluate({
      text: `#${'x'.repeat(maxRobotsTxtBytes - 1)}`, agent: 'x'.repeat(128), target: `/${'a'.repeat(4095)}`,
    })).toMatchObject({ warningCount: 0, reason: 'noGroup' })
    const text = `User-agent: *\nDisallow: /${'a*'.repeat(4000)}b$`
    expect(evaluate({ text, target: `/${'a'.repeat(4095)}` }).reason).toBe('noMatch')
  })
})
