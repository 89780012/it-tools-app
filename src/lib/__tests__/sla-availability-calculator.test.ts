import { describe, expect, it } from 'vitest'
import { calculateSlaAvailability, slaExample, type SlaInputs } from '../sla-availability-calculator'

function calculate(input: Partial<SlaInputs>) {
  return calculateSlaAvailability({ ...slaExample, ...input })
}

describe('SLA availability calculation', () => {
  it('calculates a downtime budget for a fixed period and reports a missed target', () => {
    expect(calculateSlaAvailability(slaExample)).toEqual({
      ok: true,
      report: {
        periodSeconds: '2592000', targetPercent: '99.9', allowedDowntimeSeconds: '2592',
        actual: {
          downtimeSeconds: '3000', availabilityPercentRounded: '99.884259',
          remainingBudgetSeconds: '-408', meetsTarget: false,
        },
      },
    })
  })

  it('distinguishes planning without observed data from a measured zero', () => {
    expect(calculate({ downtime: '  ' })).toEqual({
      ok: true, report: { periodSeconds: '2592000', targetPercent: '99.9', allowedDowntimeSeconds: '2592', actual: null },
    })
    expect(calculate({ downtime: '0', target: '100' })).toMatchObject({
      ok: true, report: { allowedDowntimeSeconds: '0', actual: {
        downtimeSeconds: '0', availabilityPercentRounded: '100', remainingBudgetSeconds: '0', meetsTarget: true,
      } },
    })
    expect(calculate({ downtime: '30', downtimeUnit: 'day', target: '0' })).toMatchObject({
      ok: true, report: { actual: { availabilityPercentRounded: '0', remainingBudgetSeconds: '0', meetsTarget: true } },
    })
  })

  it('treats exact equality as meeting the target across units and native numeric formats', () => {
    expect(calculate({ period: '١٫٥', periodUnit: 'hour', target: '९९,९', downtime: '５．４', downtimeUnit: 'second' })).toEqual({
      ok: true, report: {
        periodSeconds: '5400', targetPercent: '99.9', allowedDowntimeSeconds: '5.4',
        actual: { downtimeSeconds: '5.4', availabilityPercentRounded: '99.9', remainingBudgetSeconds: '0', meetsTarget: true },
      },
    })
  })

  it('uses exact values even when rounded availability appears to match the target', () => {
    expect(calculate({ downtime: '2592.001', downtimeUnit: 'second' })).toMatchObject({
      ok: true, report: { actual: { availabilityPercentRounded: '99.9', remainingBudgetSeconds: '-0.001', meetsTarget: false } },
    })
    expect(calculate({ downtime: '2591.999', downtimeUnit: 'second' })).toMatchObject({
      ok: true, report: { actual: { availabilityPercentRounded: '99.9', remainingBudgetSeconds: '0.001', meetsTarget: true } },
    })
  })

  it('retains the smallest possible budget and enforces the period limit after conversion', () => {
    expect(calculate({ period: '.001', periodUnit: 'second', target: '99.999999', downtime: '' })).toEqual({
      ok: true, report: { periodSeconds: '0.001', targetPercent: '99.999999', allowedDowntimeSeconds: '0.00000000001', actual: null },
    })
    expect(calculate({ period: '3162240000', periodUnit: 'second', downtime: '' })).toMatchObject({
      ok: true, report: { periodSeconds: '3162240000', allowedDowntimeSeconds: '3162240' },
    })
    expect(calculate({ period: '3162240000.001', periodUnit: 'second' })).toEqual({ ok: false, field: 'period', error: 'periodLimit' })
  })

  it.each([
    ['period', '', 'period'],
    ['period', '0', 'period'],
    ['period', '-1', 'period'],
    ['period', '3,000.5', 'period'],
    ['period', '1e3', 'period'],
    ['period', '0.0001', 'period'],
    ['period', '36600.001', 'periodLimit'],
    ['target', '', 'target'],
    ['target', '100.000001', 'target'],
    ['target', '99.9999999', 'target'],
    ['target', '100%', 'target'],
    ['downtime', '.', 'downtime'],
    ['downtime', '-0.001', 'downtime'],
    ['downtime', '1.0001', 'downtime'],
    ['downtime', '43200.001', 'downtimeLimit'],
  ] as const)('rejects %s input %j with %s', (field, value, error) => {
    expect(calculate({ [field]: value })).toEqual({ ok: false, field, error })
  })
})
