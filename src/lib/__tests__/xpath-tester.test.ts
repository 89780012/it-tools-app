import { describe, expect, it } from 'vitest'
import { testXPath, xpathLimits } from '../xpath-tester'

const xml = '<catalog><book id="one">A &amp; B</book><book id="two">C</book></catalog>'
const input = { xml, expression: '//book', namespaces: '' }

describe('testXPath', () => {
  it('applies predicates to XML and serializes matched nodes in document order', () => {
    expect(testXPath({ ...input, expression: '//book[2] | //book[@id="one"]' })).toEqual({
      ok: true,
      report: { type: 'nodes', count: 2, nodes: [
        { name: 'book', value: '<book id="one">A &amp; B</book>', truncated: false },
        { name: 'book', value: '<book id="two">C</book>', truncated: false },
      ] },
    })
    expect(testXPath({ ...input, expression: '//book[1]/text() | //book[2]/@id' })).toEqual({
      ok: true,
      report: { type: 'nodes', count: 2, nodes: [
        { name: '#text', value: 'A & B', truncated: false },
        { name: 'id', value: 'two', truncated: false },
      ] },
    })
  })

  it.each([
    ['count(//book)', { type: 'number', value: 2 }],
    ['string(//book[1])', { type: 'string', value: 'A & B', truncated: false }],
    ['boolean(//book[3])', { type: 'boolean', value: false }],
    ['0 div 0', { type: 'number', value: 'NaN' }],
    ['-1 div 0', { type: 'number', value: '-Infinity' }],
    ['//missing', { type: 'nodes', count: 0, nodes: [] }],
  ])('exports the XPath result of %s without coercing its type', (expression, report) => {
    expect(testXPath({ ...input, expression })).toEqual({ ok: true, report })
  })

  it.each([
    [{ xml: '  ' }, 'xml', 'xmlRequired'],
    [{ xml: '<a/><b/>' }, 'xml', 'xml'],
    [{ xml: '<!DOCTYPE catalog><catalog/>' }, 'xml', 'doctype'],
    [{ xml: xml.padEnd(xpathLimits.xml + 1) }, 'xml', 'xmlTooLong'],
    [{ expression: '' }, 'expression', 'expressionRequired'],
    [{ expression: '//book[' }, 'expression', 'invalidExpression'],
    [{ expression: '//book'.padEnd(xpathLimits.expression + 1) }, 'expression', 'expressionTooLong'],
    [{ namespaces: ' '.repeat(xpathLimits.namespaces + 1) }, 'namespaces', 'namespacesTooLong'],
  ] as const)('localizes invalid input (%#) by field and error code', (override, field, code) => {
    expect(testXPath({ ...input, ...override })).toMatchObject({ ok: false, field, code })
  })

  it.each([
    ['\r\nc urn:items', 'invalidMapping', 2],
    ['a=urn:items\na=urn:other', 'duplicatePrefix', 2],
    ['xml=urn:items', 'invalidMapping', 1],
    ['xmlns=urn:items', 'invalidMapping', 1],
    ['0prefix=urn:items', 'invalidMapping', 1],
    ['a=urn:items invalid', 'invalidMapping', 1],
  ])('reports the physical line of an invalid namespace binding (%#)', (namespaces, code, line) => {
    expect(testXPath({ ...input, namespaces })).toEqual({ ok: false, field: 'namespaces', code, line })
  })

  it('accepts input exactly at its limits and ignores an apparent declaration inside a comment', () => {
    expect(testXPath({
      xml: `<!-- <!DOCTYPE catalog> -->${xml}`.padEnd(xpathLimits.xml),
      expression: 'count(//book)'.padEnd(xpathLimits.expression),
      namespaces: 'c=urn:catalog'.padEnd(xpathLimits.namespaces),
    })).toEqual({ ok: true, report: { type: 'number', value: 2 } })
  })

  it('allows an ordinary element named parsererror and rejects real XML parse errors', () => {
    expect(testXPath({ ...input, xml: '<parsererror>Logged error</parsererror>', expression: 'string(/parsererror)' }))
      .toEqual({ ok: true, report: { type: 'string', value: 'Logged error', truncated: false } })
    expect(testXPath({ ...input, xml: '<parsererror>', expression: 'string(/parsererror)' }))
      .toMatchObject({ ok: false, field: 'xml', code: 'xml' })
  })

  it('keeps the full node count and clips export values without splitting surrogate pairs', () => {
    const prefix = 'x'.repeat(xpathLimits.value - 1)
    const source = `<r><n id="${prefix}😀"/>${'<n id="x"/>'.repeat(xpathLimits.nodes)}</r>`
    const result = testXPath({ ...input, xml: source, expression: '//n/@id' })
    expect(result.ok).toBe(true)
    if (!result.ok || result.report.type !== 'nodes') throw new Error('Expected a node result')
    expect(result.report.count).toBe(xpathLimits.nodes + 1)
    expect(result.report.nodes).toHaveLength(xpathLimits.nodes)
    expect(result.report.nodes[0]).toEqual({ name: 'id', value: prefix, truncated: true })
    expect(testXPath({ ...input, xml: source, expression: 'string(//n[1]/@id)' })).toEqual({
      ok: true, report: { type: 'string', value: prefix, truncated: true },
    })
  })
})
