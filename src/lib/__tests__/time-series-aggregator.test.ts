import { describe, expect, it } from 'vitest'
import {
  aggregateTimeSeries, timeSeriesBucketLimit, timeSeriesCsv, timeSeriesExample,
  timeSeriesSampleLimit, timeSeriesTextLimit,
} from '../time-series-aggregator'

const header = 'timestamp,value'
const timestamp = '2026-01-12T09:00:00Z'
const source = `${header}\n${timestamp},1`
const minuteTimestamp = (minutes: number) => new Date(minutes * 60_000).toISOString()

function report(input: string, interval = '15', empty = false) {
  const result = aggregateTimeSeries(input, interval, empty)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('time series aggregation', () => {
  it('groups out-of-order samples by UTC offset and assigns boundaries to the next bucket', () => {
    const output = report(timeSeriesExample, '15', true)
    expect(output).toEqual({
      samples: 4, emptyBuckets: 1, rows: [
        { start_utc: '2026-01-12T09:00:00Z', count: '2', sum: '6', mean: '3', min: '2.5', max: '3.5' },
        { start_utc: '2026-01-12T09:15:00Z', count: '1', sum: '4', mean: '4', min: '4', max: '4' },
        { start_utc: '2026-01-12T09:30:00Z', count: '0', sum: '', mean: '', min: '', max: '' },
        { start_utc: '2026-01-12T09:45:00Z', count: '1', sum: '8', mean: '8', min: '8', max: '8' },
      ],
    })
    expect(timeSeriesCsv(output)).toBe([
      'start_utc,count,sum,mean,min,max',
      '2026-01-12T09:00:00Z,2,6,3,2.5,3.5',
      '2026-01-12T09:15:00Z,1,4,4,4,4',
      '2026-01-12T09:30:00Z,0,,,,',
      '2026-01-12T09:45:00Z,1,8,8,8,8',
      '',
    ].join('\r\n'))
    expect(report(timeSeriesExample)).toEqual({
      ...output, emptyBuckets: 0, rows: output.rows.filter(row => row.count !== '0'),
    })
  })

  it('uses epoch alignment even for an interval length that does not divide a day', () => {
    expect(report(`${header}\n1970-01-01T19:00:00-05:00,2`, '7').rows[0].start_utc)
      .toBe('1970-01-01T23:55:00Z')
  })

  it('handles CSV quotes, BOM, CRLF and leap days, and counts duplicates as separate samples', () => {
    const input = [
      '\uFEFF"timestamp","value"', '"2024-02-29T23:59:59.999Z",".1"', '',
      '"2024-02-29T23:59:59.999Z","0.2"', '"2024-03-01T00:00:00Z","0"', '',
    ].join('\r\n')
    expect(report(input, '١').rows).toEqual([
      { start_utc: '2024-02-29T23:59:00Z', count: '2', sum: '0.3', mean: '0.15', min: '0.1', max: '0.2' },
      { start_utc: '2024-03-01T00:00:00Z', count: '1', sum: '0', mean: '0', min: '0', max: '0' },
    ])
  })

  it.each(['', '-'])('preserves sums and rounds half away from zero with sign %j', sign => {
    const input = [header, `${timestamp},${sign}1000000000`, `${timestamp},${sign}999999999.999999`].join('\n')
    expect(report(input).rows[0]).toMatchObject({ count: '2', sum: `${sign}1999999999.999999`, mean: `${sign}1000000000` })
  })

  it('rounds a non-terminating mean and preserves mixed-sign extremes', () => {
    const input = [header, `${timestamp},-1`, `${timestamp},2`, `${timestamp},0`].join('\n')
    expect(report(input).rows[0]).toMatchObject({ count: '3', sum: '1', mean: '0.333333', min: '-1', max: '2' })
  })

  it.each(['1970-01-01T00:00:00Z', '1969-12-31T23:00:00-01:00', '9999-12-31T23:59:59.999Z'])(
    'accepts the UTC range boundaries (%s)', value => {
      expect(report(`${header}\n${value},+000.000001`, '1440').rows[0].sum).toBe('0.000001')
    },
  )

  it.each(['1970-01-01T00:00:00+00:01', '9999-12-31T23:59:59-00:01', '2023-02-29T12:00:00Z',
    '2024-01-01T24:00:00Z', '2024-01-01T00:60:00Z', '2024-01-01T00:00:60Z',
    '2024-01-01T00:00:00+24:00', '2024-01-01T00:00:00-01:60', '2024-01-01T00:00:00',
    '2024-01-01T00:00:00.0001Z', '2024-01-01T00:00Z', ''])('rejects an invalid timestamp (%s)', invalid => {
    expect(aggregateTimeSeries(`${source}\n\n${invalid},0`, '15', false))
      .toEqual({ ok: false, field: 'source', error: 'timestamp', record: 2 })
  })

  it.each(['1000000000.000001', '-1000000001', 'Infinity', 'NaN', '1e2', '3.0000001', '2,5', '+', ''])('rejects an invalid value (%s)', invalid => {
    expect(aggregateTimeSeries(`${header}\n${timestamp},"${invalid}"`, '15', false))
      .toEqual({ ok: false, field: 'source', error: 'value', record: 1 })
  })

  it.each(['', '0', '1441', '10.5', '1e2', '01.0'])('rejects an invalid window size (%j)', interval => {
    expect(aggregateTimeSeries(source, interval, false)).toEqual({ ok: false, field: 'interval', error: 'interval' })
  })

  it.each([
    ['', 'required'], [header, 'required'], ['time,value\n2026-01-12T09:00:00Z,1', 'header'],
    [`${source},2`, 'csv'], [`${header}\n${timestamp},"1`, 'csv'],
  ])('reports missing data or malformed CSV (%j)', (input, error) => {
    expect(aggregateTimeSeries(input, '15', false)).toEqual({ ok: false, field: 'source', error })
  })

  it('bounds input size and sample count at their inclusive limits', () => {
    const maxLength = source.padEnd(timeSeriesTextLimit)
    expect(report(maxLength).samples).toBe(1)
    expect(aggregateTimeSeries(`${maxLength} `, '15', false)).toMatchObject({ error: 'length' })
    const maxRecords = header + `\n${timestamp},1`.repeat(timeSeriesSampleLimit)
    expect(report(maxRecords).rows[0].sum).toBe('5000')
    expect(aggregateTimeSeries(`${maxRecords}\n${timestamp},1`, '15', false)).toMatchObject({ error: 'sampleLimit' })
  })

  it('limits consecutive windows before filling gaps and also rejects too many occupied windows', () => {
    const dataAt = (minute: number) => `${header}\n${minuteTimestamp(0)},1\n${minuteTimestamp(minute)},2`
    const atLimit = report(dataAt(timeSeriesBucketLimit - 1), '1', true)
    expect(atLimit.rows).toHaveLength(timeSeriesBucketLimit)
    expect(atLimit.emptyBuckets).toBe(timeSeriesBucketLimit - 2)
    const pastLimit = dataAt(timeSeriesBucketLimit)
    expect(aggregateTimeSeries(pastLimit, '1', true)).toMatchObject({ error: 'bucketLimit' })
    expect(report(pastLimit, '1').rows).toHaveLength(2)
    const dense = [header, ...Array.from({ length: timeSeriesBucketLimit + 1 }, (_, index) => `${minuteTimestamp(index)},1`)].join('\n')
    expect(aggregateTimeSeries(dense, '1', false)).toMatchObject({ error: 'bucketLimit' })
  })
})
