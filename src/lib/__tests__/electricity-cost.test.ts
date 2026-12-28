import { describe, expect, it } from 'vitest'
import { calculateElectricityCost, electricityLimits } from '../electricity-cost'

const inputs = { devices: 'Fridge|80|1|480\r\n\r\nLamps|12.5|2|180', days: '30', rate: '0.25' }

describe('calculateElectricityCost', () => {
  it('calculates daily energy, billing-period energy and itemized charges', () => {
    expect(calculateElectricityCost(inputs)).toEqual({
      ok: true,
      report: {
        days: 30, ratePerKWh: '0.25', dailyKWh: '0.715', periodKWh: '21.45', periodCost: '5.3625',
        devices: [
          { name: 'Fridge', watts: '80', quantity: 1, minutesPerDay: 480,
            dailyKWh: '0.64', periodKWh: '19.2', periodCost: '4.8' },
          { name: 'Lamps', watts: '12.5', quantity: 2, minutesPerDay: 180,
            dailyKWh: '0.075', periodKWh: '2.25', periodCost: '0.5625' },
        ],
      },
    })
  })

  it('parses localized digits and decimal marks while preserving device names', () => {
    const result = calculateElectricityCost({
      devices: '  مصباح | １２，５ | ٢ | १८० \r灯 | ۰ | ۱ | ０ ', days: '३०', rate: '٫٢٥',
    })
    expect(result).toMatchObject({ ok: true, report: {
      days: 30, ratePerKWh: '0.25', periodKWh: '2.25', periodCost: '0.5625',
      devices: [{ name: 'مصباح', watts: '12.5' }, { name: '灯', periodKWh: '0', periodCost: '0' }],
    } })
  })

  it('sums unrounded values and rounds positive half ties up only for reporting', () => {
    const result = calculateElectricityCost({ devices: 'a|0.029|1|1\nb|0.029|1|1', days: '2', rate: '100' })
    expect(result).toMatchObject({ ok: true, report: {
      dailyKWh: '0.000001', periodKWh: '0.000002', periodCost: '0.0002',
      devices: [
        { dailyKWh: '0', periodKWh: '0.000001', periodCost: '0.0001' },
        { dailyKWh: '0', periodKWh: '0.000001', periodCost: '0.0001' },
      ],
    } })
    expect(calculateElectricityCost({ devices: 'a|0.03|1|1', days: '1', rate: '100' }))
      .toMatchObject({ ok: true, report: { dailyKWh: '0.000001', periodCost: '0.0001' } })
  })

  it('supports zero runtime or rate and the maximum field values without precision loss', () => {
    expect(calculateElectricityCost({ ...inputs, rate: '0' })).toMatchObject({
      ok: true, report: { periodKWh: '21.45', periodCost: '0' },
    })
    expect(calculateElectricityCost({ ...inputs, devices: 'Idle|88.5|4|0' })).toMatchObject({
      ok: true, report: { periodKWh: '0', periodCost: '0' },
    })
    const row = `Device|${electricityLimits.watts}|${electricityLimits.quantity}|${electricityLimits.minutes}`
    const devices = Array(electricityLimits.rows).fill(row).join('\n')
    expect(calculateElectricityCost({ devices, days: '366', rate: '1000000' })).toMatchObject({
      ok: true, report: { periodKWh: '2635200000', periodCost: '2635200000000000' },
    })
    expect(calculateElectricityCost({ devices: 'a|99999.999|100|1439', days: '366', rate: '999999.9999' }))
      .toMatchObject({ ok: true, report: { periodCost: '87778999113432.1001' } })
    expect(calculateElectricityCost({ ...inputs, devices: `${devices}\n${row}` })).toMatchObject({ error: 'tooManyRows' })

    const suffix = '|1|1|1'
    const exactLength = 'x'.repeat(electricityLimits.characters - suffix.length) + suffix
    expect(calculateElectricityCost({ ...inputs, devices: exactLength }).ok).toBe(true)
    expect(calculateElectricityCost({ ...inputs, devices: exactLength + '1' })).toMatchObject({ error: 'tooLong' })
  })

  it.each(['0', '367', '1.5', '1e2'])('rejects invalid billing days %s', days => {
    expect(calculateElectricityCost({ ...inputs, days })).toEqual({ ok: false, field: 'days', error: 'days' })
  })

  it.each(['-1', '', '1,000.00', '0.12345', '1000000.0001'])('rejects an invalid rate %s', rate => {
    expect(calculateElectricityCost({ ...inputs, rate })).toEqual({ ok: false, field: 'rate', error: 'rate' })
  })

  it.each([
    ['missing columns|5|3', 'rowFormat'], ['|5|1|20', 'rowFormat'], ['extra|column|5|1|20', 'rowFormat'],
    ['heater|100000.001|1|20', 'watts'], ['light|0.0001|1|20', 'watts'], ['light|4|0|20', 'quantity'],
    ['light|4|101|20', 'quantity'], ['light|4|1|1441', 'minutes'], ['light|4|1|1.5', 'minutes'],
  ])('reports the source line and the invalid field for %s', (row, error) => {
    expect(calculateElectricityCost({ ...inputs, devices: `Good|1|1|2\r\n\r\n${row}` }))
      .toEqual({ ok: false, field: 'devices', error, line: 3 })
  })

  it('rejects a list with only blank lines', () => {
    expect(calculateElectricityCost({ ...inputs, devices: '\n \r\n' }))
      .toEqual({ ok: false, field: 'devices', error: 'required' })
  })
})
