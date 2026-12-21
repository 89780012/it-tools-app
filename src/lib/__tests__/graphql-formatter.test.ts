import { describe, expect, it } from 'vitest'
import { formatGraphql, graphqlExample, graphqlTextLimit } from '../graphql-formatter'

describe('GraphQL formatting', () => {
  it('formats a query and fragment while retaining comments, names and order', async () => {
    const expected = [
      '# Fields used on the product page',
      'query ProductCard($id: ID!) {',
      '  product(id: $id) {',
      '    ...CardFields',
      '  }',
      '}',
      'fragment CardFields on Product {',
      '  id',
      '  name',
      '  price {',
      '    amount',
      '    currency',
      '  }',
      '}',
      '',
    ].join('\n')
    expect(await formatGraphql(graphqlExample, 2)).toEqual({ ok: true, value: expected })
    expect(await formatGraphql(expected, 2)).toEqual({ ok: true, value: expected })
  })

  it('uses four spaces and keeps string data intact in mutations and subscriptions', async () => {
    const source = 'mutation Save($id:ID!){update(id:$id,note:"café  ☕"){id}}\nsubscription {notifications{id}}'
    expect(await formatGraphql(source, 4)).toEqual({
      ok: true,
      value: 'mutation Save($id: ID!) {\n    update(id: $id, note: "café  ☕") {\n        id\n    }\n}\n'
        + 'subscription {\n    notifications {\n        id\n    }\n}\n',
    })
  })

  it('handles SDL, BOM and CRLF without a schema or an API', async () => {
    expect(await formatGraphql('\uFEFFtype Query{product(id:ID!):Product}\r\ntype Product{id:ID! name:String!}', 2))
      .toEqual({ ok: true, value: 'type Query {\n  product(id: ID!): Product\n}\ntype Product {\n  id: ID!\n  name: String!\n}\n' })
    expect(await formatGraphql('{ fieldOutsideThisSchema }', 2)).toEqual({
      ok: true, value: '{\n  fieldOutsideThisSchema\n}\n',
    })
  })

  it('reports syntax locations for an unexpected token and truncated input', async () => {
    expect(await formatGraphql('query {\r\n  viewer( }', 2))
      .toEqual({ ok: false, error: 'syntax', position: { line: 2, column: 11 } })
    expect(await formatGraphql('query{ viewer{id', 2))
      .toEqual({ ok: false, error: 'syntax', position: { line: 1, column: 17 } })
  })

  it('rejects empty and oversized inputs and accepts the exact UTF-16 limit', async () => {
    expect(await formatGraphql(' \r\n\t', 2)).toEqual({ ok: false, error: 'required' })
    const query = '{ viewer }'
    const exact = `#${'😀'.repeat((graphqlTextLimit - 2 - query.length) / 2)}\n${query}`
    expect(exact).toHaveLength(graphqlTextLimit)
    expect((await formatGraphql(exact, 2)).ok).toBe(true)
    expect(await formatGraphql(`${exact} `, 2)).toEqual({ ok: false, error: 'textLimit' })
  })
})
