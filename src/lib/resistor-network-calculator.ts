export const resistanceLimits = { input: 4000, branches: 12, series: 12 } as const
export const resistorNetworkExample = '100 Ω, 120 Ω\n0.22 kΩ\n0.11 kΩ'

const microOhmsPerOhm = 1_000_000
const maxMicroOhms = 100_000_000 * microOhmsPerOhm
const resistancePattern = /^([0-9]+)(?:\.([0-9]{1,6}))?[ \t\u00A0\u202F]*(Ω|kΩ?|MΩ?)?$/

type ResistanceBranch = {
  line: number
  resistorsOhms: number[]
  totalOhms: number
}

type ResistanceIssue =
  | { code: 'empty' | 'inputLimit' | 'branchLimit' }
  | { code: 'seriesLimit'; line: number }
  | { code: 'invalidValue' | 'valueLimit'; line: number; position: number }

export type ResistanceResult =
  | { ok: true; report: { equivalentOhms: number; branches: ResistanceBranch[] } }
  | { ok: false; issue: ResistanceIssue }

export function calculateResistorNetwork(source: string): ResistanceResult {
  if (source.length > resistanceLimits.input) return { ok: false, issue: { code: 'inputLimit' } }
  const lines = source.split(/\r\n|\n|\r/)
    .map((text, index) => ({ text: text.trim(), line: index + 1 }))
    .filter(({ text }) => text !== '')
  if (!lines.length) return { ok: false, issue: { code: 'empty' } }
  if (lines.length > resistanceLimits.branches) return { ok: false, issue: { code: 'branchLimit' } }

  const branches: ResistanceBranch[] = []
  const seriesTotals: number[] = []
  for (const { text, line } of lines) {
    const values = text.split(',')
    if (values.length > resistanceLimits.series) return { ok: false, issue: { code: 'seriesLimit', line } }

    const resistorsOhms: number[] = []
    let totalMicroOhms = 0
    for (const [index, token] of values.entries()) {
      const position = index + 1
      const match = resistancePattern.exec(token.trim().normalize('NFC'))
      if (!match) return { ok: false, issue: { code: 'invalidValue', line, position } }
      const [, whole, fraction = '', unit = 'Ω'] = match
      const scale = unit.startsWith('M') ? 1_000_000 : unit.startsWith('k') ? 1_000 : 1
      const microOhms = (Number(whole) * microOhmsPerOhm + Number(fraction.padEnd(6, '0'))) * scale
      if (microOhms > maxMicroOhms) return { ok: false, issue: { code: 'valueLimit', line, position } }
      totalMicroOhms += microOhms
      resistorsOhms.push(microOhms / microOhmsPerOhm)
    }
    seriesTotals.push(totalMicroOhms)
    branches.push({ line, resistorsOhms, totalOhms: totalMicroOhms / microOhmsPerOhm })
  }

  // A zero-ohm branch shorts the parallel network. Otherwise sum conductance relative to the smallest branch.
  const smallest = Math.min(...seriesTotals)
  const equivalentOhms = smallest === 0 ? 0
    : smallest / seriesTotals.reduce((sum, total) => sum + smallest / total, 0) / microOhmsPerOhm
  return { ok: true, report: { equivalentOhms, branches } }
}
