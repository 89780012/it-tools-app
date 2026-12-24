export const pairwiseLimits = { min: 2, max: 12, label: 100, input: 16_000 }

export const pairwiseExample = [
  'Browser: Chrome | Firefox | Safari',
  'OS: Windows | macOS',
  'Locale: en | zh | ar',
  'Theme: Light | Dark',
].join('\n')

type Parameter = { name: string; values: string[] }
type Issue =
  | { code: 'inputLimit' | 'parameterCount' }
  | { code: 'definition' | 'duplicateParameter' | 'valueCount' | 'emptyValue' | 'duplicateValue' | 'labelLimit'; line: number }

export type PairwiseReport = {
  parameters: string[]
  cases: string[][]
  pairCount: number
  fullCount: number
}

type Choice = { parameter: number; value: number }
type Pair = [Choice, Choice]

function pairKey(first: Choice, second: Choice) {
  const [left, right] = first.parameter < second.parameter ? [first, second] : [second, first]
  return `${left.parameter}:${left.value},${right.parameter}:${right.value}`
}

function coverPairs(parameters: Parameter[]): PairwiseReport {
  const choices = parameters.map(({ values }, parameter) => values.map((_, value) => ({ parameter, value })))
  const pending = new Map<string, Pair>()
  for (const [index, group] of choices.entries()) {
    for (let other = index + 1; other < choices.length; other++) {
      for (const first of group) {
        for (const second of choices[other]) pending.set(pairKey(first, second), [first, second])
      }
    }
  }

  const pairCount = pending.size
  const cases: string[][] = []
  while (true) {
    const next = pending.values().next()
    if (next.done) break
    // Seed with an uncovered pair so every case makes progress. For each remaining
    // parameter, prefer the value that covers the most pairs with choices already made.
    const selected = [...next.value]
    const row: Choice[] = new Array(choices.length)
    for (const choice of selected) row[choice.parameter] = choice
    for (const [index, group] of choices.entries()) {
      if (row[index]) continue
      let best = group[0]
      let bestScore = -1
      for (const candidate of group) {
        const score = selected.reduce((sum, choice) => sum + Number(pending.has(pairKey(choice, candidate))), 0)
        if (score > bestScore) {
          best = candidate
          bestScore = score
        }
      }
      selected.push(best)
      row[index] = best
    }
    for (const [index, first] of selected.entries()) {
      for (let other = index + 1; other < selected.length; other++) pending.delete(pairKey(first, selected[other]))
    }
    cases.push(row.map(({ parameter, value }) => parameters[parameter].values[value]))
  }

  return {
    parameters: parameters.map(parameter => parameter.name),
    cases,
    pairCount,
    fullCount: parameters.reduce((total, parameter) => total * parameter.values.length, 1),
  }
}

export function generatePairwiseTests(source: string): { ok: true; report: PairwiseReport } | { ok: false; issue: Issue } {
  const { min, max, label, input } = pairwiseLimits
  if (source.length > input) return { ok: false, issue: { code: 'inputLimit' } }
  const lines = source.split(/\r\n|\n|\r/)
    .map((text, index) => ({ text: text.trim(), line: index + 1 }))
    .filter(({ text }) => text)
  if (lines.length < min || lines.length > max) return { ok: false, issue: { code: 'parameterCount' } }

  const parameters: Parameter[] = []
  const names = new Set<string>()
  for (const { text, line } of lines) {
    const separator = text.indexOf(':')
    if (separator < 1) return { ok: false, issue: { code: 'definition', line } }
    const name = text.slice(0, separator).trim()
    const values = text.slice(separator + 1).split('|').map(value => value.trim())
    if (values.some(value => !value)) return { ok: false, issue: { code: 'emptyValue', line } }
    if (values.length < min || values.length > max) return { ok: false, issue: { code: 'valueCount', line } }
    if (name.length > label || values.some(value => value.length > label)) return { ok: false, issue: { code: 'labelLimit', line } }
    if (names.has(name)) return { ok: false, issue: { code: 'duplicateParameter', line } }
    if (new Set(values).size !== values.length) return { ok: false, issue: { code: 'duplicateValue', line } }
    names.add(name)
    parameters.push({ name, values })
  }

  return { ok: true, report: coverPairs(parameters) }
}

export function pairwiseJson({ parameters, cases }: PairwiseReport) {
  return JSON.stringify(cases.map(row => Object.fromEntries(parameters.map((name, index) => [name, row[index]]))), null, 2)
}
