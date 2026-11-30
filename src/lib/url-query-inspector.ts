export const QUERY_MAX_INPUT = 100_000
export const QUERY_MAX_PAIRS = 500
const COMPONENT_MAX = 8_192

export type QueryErrorCode = 'length' | 'pairs' | 'component' | 'encoding'

export class QueryError extends Error {
  constructor(public code: QueryErrorCode, public position = 0) {
    super(code)
  }
}

export interface QueryPair {
  key: string
  value: string
  hasEquals: boolean
}

export interface QueryInspection {
  pairs: QueryPair[]
  normalized: string
}

function decodeComponent(value: string, position: number): string {
  if (value.length > COMPONENT_MAX) throw new QueryError('component', position)
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    throw new QueryError('encoding', position)
  }
}

function encodeComponent(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, '+')
}

/** Inspect an application/x-www-form-urlencoded query without making a request. */
export function inspectQuery(input: string): QueryInspection {
  if (input.length > QUERY_MAX_INPUT) throw new QueryError('length')
  const hash = input.indexOf('#')
  const beforeFragment = hash >= 0 ? input.slice(0, hash) : input
  let value = beforeFragment
  const question = value.indexOf('?')
  if (question >= 0) value = value.slice(question + 1)
  else if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) value = ''
  if (!value) return { pairs: [], normalized: '' }
  const segments = value.split('&')
  if (segments.length > QUERY_MAX_PAIRS) throw new QueryError('pairs')
  const pairs = segments.map((segment, index) => {
    const equals = segment.indexOf('=')
    const rawKey = equals < 0 ? segment : segment.slice(0, equals)
    const rawValue = equals < 0 ? '' : segment.slice(equals + 1)
    return {
      key: decodeComponent(rawKey, index),
      value: decodeComponent(rawValue, index),
      hasEquals: equals >= 0,
    }
  })
  const normalized = pairs.map(pair => `${encodeComponent(pair.key)}${pair.hasEquals ? `=${encodeComponent(pair.value)}` : ''}`).join('&')
  return { pairs, normalized }
}

export const QUERY_EXAMPLE = 'https://example.test/search?q=hello+world&tag=dev&tag=tools&empty=&flag&encoded=%E2%9C%93'
