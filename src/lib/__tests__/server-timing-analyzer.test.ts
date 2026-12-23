import { describe, expect, it } from 'vitest'
import { parseServerTiming, ServerTimingError, serverTimingExample, serverTimingLimits } from '../server-timing-analyzer'

describe('parseServerTiming', () => {
  it('accepts a bare value with empty HTTP list members and decodes quoted separators and escapes', () => {
    const source = String.raw`, db ; dur = "1.25e1" ; desc="café, 数据; \"récent\" \\ 😀"; zone=us-east, , cache;dur=0, proxy,`
    expect(parseServerTiming(source)).toEqual([
      { name: 'db', durationMs: 12.5, description: 'café, 数据; "récent" \\ 😀', parameters: [
        { name: 'dur', value: '1.25e1' }, { name: 'desc', value: 'café, 数据; "récent" \\ 😀' }, { name: 'zone', value: 'us-east' },
      ] },
      { name: 'cache', durationMs: 0, description: null, parameters: [{ name: 'dur', value: '0' }] },
      { name: 'proxy', durationMs: null, description: null, parameters: [] },
    ])
  })

  it('accepts repeated prefixed lines and retains duplicate metrics and parameters in order', () => {
    const metrics = parseServerTiming('SERVER-TIMING: Db;DUR=5;dur=.5;dur=0;desc="";desc=second\r\n\r\n\tserver-timing: Db;dur=3.')
    expect(metrics).toHaveLength(2)
    expect(metrics[0]).toEqual({
      name: 'Db', durationMs: 0.5, description: '', parameters: [
        { name: 'DUR', value: '5' }, { name: 'dur', value: '.5' }, { name: 'dur', value: '0' },
        { name: 'desc', value: '' }, { name: 'desc', value: 'second' },
      ],
    })
    expect(metrics[1]).toMatchObject({ name: 'Db', durationMs: 3 })
    expect(parseServerTiming(serverTimingExample).map(metric => metric.name)).toEqual(['app', 'db', 'cache', 'render'])
  })

  it.each([
    ['', 'required', 0, 0],
    [' , , ', 'required', 0, 0],
    ['Server-Timing: app\ncache', 'header', 2, 1],
    ['Server-Timing: app\n\nContent-Type: text/plain', 'header', 3, 1],
    ['app;dur', 'syntax', 1, 8],
    ['app;dur=1 junk', 'syntax', 1, 11],
    ['app;desc="unfinished', 'syntax', 1, 10],
    ['app;desc="unfinished\\', 'syntax', 1, 10],
    ['app;desc="bad\u0000text"', 'syntax', 1, 14],
    ['app;desc="bad\uD800text"', 'syntax', 1, 14],
    ['app;dur=-0.25', 'duration', 1, 9],
    ['app;dur="12,5"', 'duration', 1, 9],
    ['app;dur=12ms', 'duration', 1, 9],
    ['app;dur=0xF', 'duration', 1, 9],
    ['app;dur=1e999', 'duration', 1, 9],
    ['app;dur=1e-999', 'duration', 1, 9],
  ])('rejects input %j with a precise %s error', (source, code, line, column) => {
    expect(() => parseServerTiming(source)).toThrow(ServerTimingError)
    expect(() => parseServerTiming(source)).toThrow(expect.objectContaining({ code, line, column }))
  })

  it('accepts the limits and rejects the next metric, parameter or UTF-16 code unit', () => {
    const metrics = Array(serverTimingLimits.metrics).fill('hit').join(',')
    expect(parseServerTiming(metrics)).toHaveLength(serverTimingLimits.metrics)
    expect(() => parseServerTiming(`${metrics},hit`)).toThrow(expect.objectContaining({ code: 'metrics', column: 401 }))
    const parameters = 'db' + ';ext=1'.repeat(serverTimingLimits.parameters)
    expect(parseServerTiming(parameters)[0].parameters).toHaveLength(serverTimingLimits.parameters)
    expect(() => parseServerTiming(`${parameters};ext=2`)).toThrow(expect.objectContaining({ code: 'parameters' }))
    const long = 'db' + ' '.repeat(serverTimingLimits.characters - 2)
    expect(parseServerTiming(long)).toHaveLength(1)
    expect(() => parseServerTiming(`${long} `)).toThrow(expect.objectContaining({ code: 'length' }))
  })
})
