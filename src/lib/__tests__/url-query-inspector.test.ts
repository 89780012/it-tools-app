import { describe, expect, it } from 'vitest'
import { inspectQuery, QueryError, QUERY_MAX_PAIRS } from '@/lib/url-query-inspector'

describe('inspectQuery', () => {
  it('decodes a URL while preserving order, duplicates, flags and empty values', () => {
    const result = inspectQuery('https://example.test/search?q=hello+world&tag=dev&tag=tools&empty=&flag&encoded=%E2%9C%93')
    expect(result.pairs).toEqual([
      { key: 'q', value: 'hello world', hasEquals: true },
      { key: 'tag', value: 'dev', hasEquals: true },
      { key: 'tag', value: 'tools', hasEquals: true },
      { key: 'empty', value: '', hasEquals: true },
      { key: 'flag', value: '', hasEquals: false },
      { key: 'encoded', value: '✓', hasEquals: true },
    ])
    expect(result.normalized).toBe('q=hello+world&tag=dev&tag=tools&empty=&flag&encoded=%E2%9C%93')
  })

  it('accepts empty query strings and a leading question mark', () => {
    expect(inspectQuery('').pairs).toEqual([])
    expect(inspectQuery('?a=1').normalized).toBe('a=1')
    expect(inspectQuery('https://example.test/#?not-a-query=1').pairs).toEqual([])
  })

  it('rejects malformed encoding and pair overflow', () => {
    expect(() => inspectQuery('a=%ZZ')).toThrowError(QueryError)
    expect(() => inspectQuery(Array(QUERY_MAX_PAIRS + 1).fill('a=1').join('&'))).toThrowError(QueryError)
    expect(() => inspectQuery('x='.concat('a'.repeat(8193)))).toThrowError(QueryError)
  })
})
