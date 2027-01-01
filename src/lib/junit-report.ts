import { parseLocalXml } from './local-xml'

export const junitLimits = { characters: 1_000_000, cases: 2_000 }

export const junitExample = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="CI build" tests="4" failures="1" errors="1" skipped="1">
  <testsuite name="Checkout" tests="2">
    <testcase classname="shop.CartTest" name="adds an item" time="0.012" />
    <testcase classname="shop.CartTest" name="applies a discount" time="0.031">
      <failure type="AssertionError" message="Expected 19.99, got 24.99">AssertionError: Expected 19.99, got 24.99
  at shop.CartTest.appliesDiscount(CartTest.java:42)</failure>
    </testcase>
  </testsuite>
  <testsuite name="Integration" tests="2">
    <testcase classname="shop.InventoryTest" name="connects to inventory" time="0.080">
      <error type="TimeoutError" message="Inventory fixture timed out" />
    </testcase>
    <testcase classname="shop.InventoryTest" name="checks reserved stock">
      <skipped message="Fixture unavailable" />
    </testcase>
  </testsuite>
</testsuites>`

export const junitStatuses = ['passed', 'failed', 'error', 'skipped'] as const
type CaseStatus = typeof junitStatuses[number]
type DiagnosticStatus = Exclude<CaseStatus, 'passed'>
const diagnosticTags = { failure: 'failed', error: 'error', skipped: 'skipped' } as const

interface Diagnostic {
  status: DiagnosticStatus
  type: string | null
  message: string | null
  text: string | null
}

export interface JUnitCase {
  suiteIndex: number
  name: string | null
  className: string | null
  durationSeconds: number | null
  status: CaseStatus
  diagnostics: Diagnostic[]
}

export interface JUnitReport {
  counts: Record<CaseStatus, number> & { total: number }
  suites: Array<{ name: string | null; parentIndex: number | null }>
  cases: JUnitCase[]
}

type ParseError = 'empty' | 'tooLong' | 'doctype' | 'xml' | 'root' | 'tooMany'
type ParseResult = { ok: true; report: JUnitReport } | { ok: false; error: ParseError }
export type JUnitFileError = 'tooLong' | 'fileRead' | 'encoding'
type FileResult = { ok: true; source: string } | { ok: false; error: JUnitFileError }

export async function readJUnitXml(file: Pick<Blob, 'size' | 'arrayBuffer'>): Promise<FileResult> {
  // UTF-8 uses at most three bytes per UTF-16 code unit, plus an optional BOM.
  if (file.size > junitLimits.characters * 3 + 3) return { ok: false, error: 'tooLong' }

  let bytes: ArrayBuffer
  try {
    bytes = await file.arrayBuffer()
  } catch {
    return { ok: false, error: 'fileRead' }
  }

  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return { ok: false, error: 'encoding' }
  }
  return source.length > junitLimits.characters ? { ok: false, error: 'tooLong' } : { ok: true, source }
}

function attribute(node: Element, name: string) {
  return node.getAttribute(name)?.trim() || null
}

function readDuration(node: Element) {
  const value = attribute(node, 'time')
  if (value === null || !/^\+?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:e[+-]?[0-9]+)?$/i.test(value)) return null
  const seconds = Number(value)
  return Number.isFinite(seconds) ? seconds : null
}

function readCase(node: Element, suiteIndex: number): JUnitCase {
  const diagnostics: Diagnostic[] = []
  for (const child of node.children) {
    if (child.namespaceURI !== node.namespaceURI) continue
    const tag = child.localName
    if (tag === 'failure' || tag === 'error' || tag === 'skipped') {
      diagnostics.push({
        status: diagnosticTags[tag],
        type: attribute(child, 'type'),
        message: attribute(child, 'message'),
        text: child.textContent?.trim() || null,
      })
    }
  }
  const priority = ['error', 'failed', 'skipped'] as const
  const status = priority.find(candidate => diagnostics.some(diagnostic => diagnostic.status === candidate)) ?? 'passed'
  return {
    suiteIndex, name: attribute(node, 'name'), className: attribute(node, 'classname'),
    durationSeconds: readDuration(node), status, diagnostics,
  }
}

export function inspectJUnitReport(source: string): ParseResult {
  if (source.length > junitLimits.characters) return { ok: false, error: 'tooLong' }
  if (!source.trim()) return { ok: false, error: 'empty' }
  const parsed = parseLocalXml(source.replace(/^\uFEFF/, ''))
  if ('error' in parsed) return { ok: false, error: parsed.error }

  const { root } = parsed
  if (root.localName !== 'testsuite' && root.localName !== 'testsuites') return { ok: false, error: 'root' }

  const report: JUnitReport = {
    counts: { total: 0, passed: 0, failed: 0, error: 0, skipped: 0 },
    suites: [], cases: [],
  }
  // Walk suites in document order and keep suite names in a single table.
  const pending: Array<{ node: Element; suiteIndex: number | null }> = [{ node: root, suiteIndex: null }]
  while (pending.length) {
    const { node, suiteIndex } = pending.pop()!
    if (node.namespaceURI !== root.namespaceURI) continue
    if (node.localName === 'testcase' && suiteIndex !== null && node.parentElement?.localName === 'testsuite') {
      if (report.cases.length === junitLimits.cases) return { ok: false, error: 'tooMany' }
      const entry = readCase(node, suiteIndex)
      report.cases.push(entry)
      report.counts[entry.status]++
      continue
    }
    if (node.localName !== 'testsuite' && node.localName !== 'testsuites') continue

    let childSuiteIndex = suiteIndex
    if (node.localName === 'testsuite') {
      childSuiteIndex = report.suites.length
      report.suites.push({ name: attribute(node, 'name'), parentIndex: suiteIndex })
    }
    for (let child = node.lastElementChild; child; child = child.previousElementSibling) {
      pending.push({ node: child, suiteIndex: childSuiteIndex })
    }
  }
  report.counts.total = report.cases.length
  return { ok: true, report }
}
