// Skip comments, CDATA and processing instructions when looking for a DTD.
// Unterminated sections run to the end and are then rejected by the XML parser.
const xmlDeclarations = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<\?[\s\S]*?(?:\?>|$)|<!DOCTYPE\b/g

export function parseLocalXml(source: string): { root: Element } | { error: 'doctype' | 'xml' } {
  for (const [declaration] of source.matchAll(xmlDeclarations)) {
    if (declaration.startsWith('<!DOCTYPE')) return { error: 'doctype' }
  }
  const document = new DOMParser().parseFromString(source, 'application/xml')
  const root = document.documentElement
  if (!root || root.localName === 'parsererror' ||
    document.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length ||
    document.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'parsererror').length) return { error: 'xml' }
  if (document.doctype) return { error: 'doctype' }
  return { root }
}
