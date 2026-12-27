import { parseLocalXml } from './local-xml'

export const xpathLimits = { xml: 50_000, expression: 512, namespaces: 2_048, nodes: 100, value: 2_000 }

export const xpathExample = {
  xml: `<catalog xmlns="urn:example:catalog">
  <book id="BK-101" qty="3"/>
  <book id="BK-102" qty="0"/>
  <book id="BK-103" qty="5"/>
</catalog>`,
  expression: '//c:book[@qty>0]/@id',
  namespaces: 'c=urn:example:catalog',
}

type XPathInput = typeof xpathExample
type XPathField = keyof XPathInput
type XPathErrorCode =
  | 'xmlRequired' | 'xmlTooLong' | 'xml' | 'doctype'
  | 'expressionRequired' | 'expressionTooLong' | 'invalidExpression' | 'unboundPrefix'
  | 'namespacesTooLong' | 'invalidMapping' | 'duplicatePrefix'

interface TextValue {
  value: string
  truncated: boolean
}

type XPathReport =
  | { type: 'nodes'; count: number; nodes: Array<TextValue & { name: string }> }
  | { type: 'string'; value: string; truncated: boolean }
  | { type: 'number'; value: number | string }
  | { type: 'boolean'; value: boolean }

type XPathFailure = { ok: false; field: XPathField; code: XPathErrorCode; line?: number }
type XPathTestResult = { ok: true; report: XPathReport } | XPathFailure

function failure(field: XPathField, code: XPathErrorCode, line?: number): XPathFailure {
  return { ok: false, field, code, line }
}

function readNamespaces(source: string) {
  const mappings = new Map([['xml', 'http://www.w3.org/XML/1998/namespace']])
  for (const [index, line] of source.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    const match = /^([A-Za-z_][\w.-]*)\s*=\s*(\S+)$/.exec(line.trim())
    if (!match || match[1] === 'xml' || match[1] === 'xmlns') {
      return failure('namespaces', 'invalidMapping', index + 1)
    }
    const [, prefix, uri] = match
    if (mappings.has(prefix)) return failure('namespaces', 'duplicatePrefix', index + 1)
    mappings.set(prefix, uri)
  }
  return { ok: true as const, mappings }
}

function limitValue(value: string): TextValue {
  if (value.length <= xpathLimits.value) return { value, truncated: false }
  // Avoid cutting a surrogate pair in half.
  return { value: value.slice(0, xpathLimits.value).replace(/[\uD800-\uDBFF]$/, ''), truncated: true }
}

export function testXPath({ xml, expression, namespaces }: XPathInput): XPathTestResult {
  if (xml.length > xpathLimits.xml) return failure('xml', 'xmlTooLong')
  if (!xml.trim()) return failure('xml', 'xmlRequired')
  if (expression.length > xpathLimits.expression) return failure('expression', 'expressionTooLong')
  if (!expression.trim()) return failure('expression', 'expressionRequired')
  if (namespaces.length > xpathLimits.namespaces) return failure('namespaces', 'namespacesTooLong')
  const parsed = parseLocalXml(xml)
  if ('error' in parsed) return failure('xml', parsed.error)

  const bindings = readNamespaces(namespaces)
  if (!bindings.ok) return bindings

  const document = parsed.root.ownerDocument
  let result: XPathResult
  try {
    const query = document.createExpression(expression, prefix => bindings.mappings.get(prefix ?? '') ?? null)
    result = query.evaluate(document, XPathResult.ANY_TYPE, null)
    if (result.resultType === XPathResult.UNORDERED_NODE_ITERATOR_TYPE) {
      result = query.evaluate(document, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null)
    }
  } catch (error) {
    return failure('expression', error instanceof DOMException && error.name === 'NamespaceError'
      ? 'unboundPrefix' : 'invalidExpression')
  }

  switch (result.resultType) {
    case XPathResult.NUMBER_TYPE: {
      const value = result.numberValue
      return { ok: true, report: { type: 'number', value: Number.isFinite(value) ? value : String(value) } }
    }
    case XPathResult.STRING_TYPE:
      return { ok: true, report: { type: 'string', ...limitValue(result.stringValue) } }
    case XPathResult.BOOLEAN_TYPE:
      return { ok: true, report: { type: 'boolean', value: result.booleanValue } }
    default: {
      const count = result.snapshotLength
      const serializer = new XMLSerializer()
      const nodes = Array.from({ length: Math.min(count, xpathLimits.nodes) }, (_, index) => {
        const node = result.snapshotItem(index)!
        return { name: node.nodeName, ...limitValue(node.nodeValue ?? serializer.serializeToString(node)) }
      })
      return { ok: true, report: { type: 'nodes', count, nodes } }
    }
  }
}
