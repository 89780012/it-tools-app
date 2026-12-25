import { describe, expect, it } from 'vitest'
import { calculateResistorNetwork, resistanceLimits, resistorNetworkExample } from '../resistor-network-calculator'

function reportFor(source: string) {
  const result = calculateResistorNetwork(source)
  if (!result.ok) throw new Error(JSON.stringify(result.issue))
  return result.report
}

describe('resistor network', () => {
  it('adds series resistors and converts their branch totals to a parallel equivalent', () => {
    expect(reportFor(resistorNetworkExample)).toEqual({
      equivalentOhms: 55,
      branches: [
        { line: 1, resistorsOhms: [100, 120], totalOhms: 220 },
        { line: 2, resistorsOhms: [220], totalOhms: 220 },
        { line: 3, resistorsOhms: [110], totalOhms: 110 },
      ],
    })
    expect(reportFor('3\n6').equivalentOhms).toBe(2)
    expect(reportFor('0.1, 0.2').equivalentOhms).toBe(0.3)
  })

  it('handles mixed units, typographic ohm signs and blank lines while preserving source line numbers', () => {
    expect(reportFor('\r\n 100\u00A0Ω, 1.25 k, 2 M \r\n\r\n3 MΩ').branches).toEqual([
      { line: 2, resistorsOhms: [100, 1250, 2_000_000], totalOhms: 2_001_350 },
      { line: 4, resistorsOhms: [3_000_000], totalOhms: 3_000_000 },
    ])
  })

  it('accepts zero-ohm jumpers and treats only a zero-total branch as an ideal short', () => {
    expect(reportFor('0, 22\n22').equivalentOhms).toBe(11)
    expect(reportFor('22\n0, 0k').equivalentOhms).toBe(0)
    expect(calculateResistorNetwork('0\nN/A')).toEqual({ ok: false, issue: { code: 'invalidValue', line: 2, position: 1 } })
  })

  it('keeps full-size branch totals exact and handles a very small parallel equivalent', () => {
    const fullBranch = Array(resistanceLimits.series).fill('100 MΩ').join(',')
    const network = reportFor(Array(resistanceLimits.branches).fill(fullBranch).join('\n'))
    expect(network.branches).toHaveLength(12)
    expect(network.branches[0].totalOhms).toBe(1_200_000_000)
    expect(network.equivalentOhms).toBe(100_000_000)
    expect(reportFor(Array(12).fill('0.000001').join('\n')).equivalentOhms).toBeCloseTo(1e-6 / 12, 18)
    expect(reportFor('100 MΩ\n0.000001').equivalentOhms).toBeCloseTo(1e-6, 18)
  })

  it.each(['', '-1', '1e3', '.5', '0.0000001', '10 mΩ', '3 KΩ', '3 V', '0x10', '∞'])('rejects invalid resistor token %j with its original position', token => {
    expect(calculateResistorNetwork(`1\n\n22,${token}`)).toEqual({
      ok: false, issue: { code: 'invalidValue', line: 3, position: 2 },
    })
  })

  it('distinguishes empty input, overflow, and the three input size limits', () => {
    expect(calculateResistorNetwork('  \n')).toEqual({ ok: false, issue: { code: 'empty' } })
    expect(calculateResistorNetwork('100000000.000001')).toEqual({ ok: false, issue: { code: 'valueLimit', line: 1, position: 1 } })
    expect(calculateResistorNetwork('2' + '0'.repeat(500))).toEqual({ ok: false, issue: { code: 'valueLimit', line: 1, position: 1 } })
    expect(calculateResistorNetwork('1'.padEnd(resistanceLimits.input + 1))).toEqual({ ok: false, issue: { code: 'inputLimit' } })
    expect(reportFor('1'.padEnd(resistanceLimits.input)).equivalentOhms).toBe(1)
    expect(calculateResistorNetwork(Array(13).fill('1').join('\n'))).toEqual({ ok: false, issue: { code: 'branchLimit' } })
    expect(calculateResistorNetwork('\n' + Array(13).fill('1').join(','))).toEqual({ ok: false, issue: { code: 'seriesLimit', line: 2 } })
  })
})
