import { isLosslessNumber, stringify } from 'lossless-json'
import { LosslessJsonDocumentError, readLosslessJsonDocument } from './lossless-json-document'

export const redactionLimits = { input: 200_000, depth: 64, names: 40, rules: 4_096, output: 1_000_000 }
export const redactionMarker = '[REDACTED]'
export type RedactionMode = 'mask' | 'remove'

export const redactionExample = {
  source: `{
  "requestId": 9007199254740993,
  "account": {
    "email": "owner@example.com",
    "accessToken": "example-token"
  },
  "contacts": [
    { "email": "support@example.com", "role": "support" }
  ]
}`,
  rules: '["email", "accessToken"]',
}

type RedactionError =
  | { field: 'source'; code: LosslessJsonDocumentError['code'] | 'outputLimit' }
  | { field: 'rules'; code: 'rulesLimit' | 'invalidRules' | 'tooManyNames' }
  | { field: 'rules'; code: 'duplicateName'; item: number }

type RedactionResult =
  | { ok: false; error: RedactionError }
  | { ok: true; output: string; matches: { name: string; count: number }[]; total: number }

export function redactJson(source: string, rules: string, mode: RedactionMode): RedactionResult {
  let document: unknown
  try {
    document = readLosslessJsonDocument(source, redactionLimits)
  } catch (error) {
    if (error instanceof LosslessJsonDocumentError) {
      return { ok: false, error: { field: 'source', code: error.code } }
    }
    throw error
  }

  if (rules.length > redactionLimits.rules) return { ok: false, error: { field: 'rules', code: 'rulesLimit' } }
  let names: unknown
  try {
    names = JSON.parse(rules)
  } catch {
    return { ok: false, error: { field: 'rules', code: 'invalidRules' } }
  }
  if (!Array.isArray(names) || !names.length || !names.every(name => typeof name === 'string')) {
    return { ok: false, error: { field: 'rules', code: 'invalidRules' } }
  }
  if (names.length > redactionLimits.names) return { ok: false, error: { field: 'rules', code: 'tooManyNames' } }
  const counts = new Map<string, number>()
  for (const [index, name] of names.entries()) {
    if (counts.has(name)) return { ok: false, error: { field: 'rules', code: 'duplicateName', item: index + 1 } }
    counts.set(name, 0)
  }

  let total = 0
  function visit(value: unknown) {
    if (Array.isArray(value)) {
      value.forEach(visit)
    } else if (value !== null && typeof value === 'object' && !isLosslessNumber(value)) {
      const record = value as Record<string, unknown>
      for (const [name, child] of Object.entries(record)) {
        // Count direct matches in the original document, even inside a value
        // whose enclosing property will itself be removed or masked.
        visit(child)
        const count = counts.get(name)
        if (count === undefined) continue
        counts.set(name, count + 1)
        total++
        if (mode === 'remove') delete record[name]
        else record[name] = redactionMarker
      }
    }
  }
  visit(document)

  const output = total ? stringify(document, null, 2)! : ''
  if (output.length > redactionLimits.output) return { ok: false, error: { field: 'source', code: 'outputLimit' } }
  return { ok: true, output, matches: Array.from(counts, ([name, count]) => ({ name, count })), total }
}
