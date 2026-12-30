import { describe, expect, it } from 'vitest'
import { calculateSchedule, scheduleExample, scheduleLimits } from '../critical-path-calculator'

function schedule(input: string) {
  const result = calculateSchedule(input)
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return result.report
}

describe('calculateSchedule', () => {
  it('schedules a fork and merge, with a milestone and a separate terminal', () => {
    const result = schedule(scheduleExample)
    expect(result.duration).toBe(8.5)
    expect(result.criticalPath).toEqual(['Design', 'API', 'QA', 'Release'])
    expect(result.tasks.map(task => task.name)).toEqual(['Design', 'API', 'Interface', 'Release notes', 'QA', 'Release'])
    expect(result.tasks[2]).toEqual({ name: 'Interface', duration: 3, prerequisites: ['Design'],
      earliestStart: 2.5, earliestFinish: 5.5, latestStart: 3.5, latestFinish: 6.5, totalFloat: 1, critical: false })
    expect(result.tasks[3]).toMatchObject({ earliestFinish: 3.5, latestStart: 7.5, latestFinish: 8.5, totalFloat: 5 })
    expect(result.tasks[0]).toMatchObject({ earliestStart: 0, latestStart: 0, latestFinish: 2.5, totalFloat: 0 })
    expect(result.tasks[5]).toMatchObject({ duration: 0, earliestStart: 8.5, latestFinish: 8.5, critical: true })
  })

  it('compares tied decimal paths exactly and marks all zero-float tasks', () => {
    const result = schedule('C | 0 | B, Y, A\r\n\r\nA | 0.30 |\r\nB | 0.2 | X\r\nX | 0.1\r\nY | 0.29\r\nOther | 0.3')
    expect(result.duration).toBe(0.3)
    expect(result.criticalPath).toEqual(['Other'])
    expect(result.tasks.filter(task => task.critical).map(task => task.name)).toEqual(['A', 'Other', 'X', 'B', 'C'])
    expect(result.tasks.find(task => task.name === 'Y')).toMatchObject({ totalFloat: 0.01, critical: false })
    expect(schedule('Done | 0 | B, A\nA | 0.3\nX | 0.1\nB | 0.2 | X').criticalPath).toEqual(['X', 'B', 'Done'])
  })

  it('keeps zero-time dependencies in an all-milestone path and treats names literally', () => {
    const result = schedule('完成 | 0 | __proto__\n__proto__ | 0 | A\nA | 0\na | 0')
    expect(result.duration).toBe(0)
    expect(result.criticalPath).toEqual(['a'])
    expect(result.tasks.every(task => task.critical)).toBe(true)
    expect(schedule('完成 | 0 | __proto__\n__proto__ | 0 | A\nA | 0').criticalPath).toEqual(['A', '__proto__', '完成'])
  })

  it.each([
    ['\n  \t', { code: 'empty' }],
    ['A', { code: 'row', line: 1 }],
    ['A | 1 | B,', { code: 'row', line: 1 }],
    ['A | 1 | B | C', { code: 'row', line: 1 }],
    ['A,B | 1', { code: 'row', line: 1 }],
    ['A\u0000 | 1', { code: 'row', line: 1 }],
    [`${'é'.repeat(81)} | 1`, { code: 'row', line: 1 }],
    ['A | -1', { code: 'duration', line: 1 }],
    ['A | 1,25', { code: 'duration', line: 1 }],
    ['A | 0.001', { code: 'duration', line: 1 }],
    ['A | 1e2', { code: 'duration', line: 1 }],
    ['A | 1000000.01', { code: 'duration', line: 1 }],
    ['A | 1\n\n A | 2', { code: 'duplicateTask', line: 3, detail: 'A' }],
    ['A | 1\nB | 1 | A, A', { code: 'duplicateDependency', line: 2, detail: 'A' }],
    ['A | 1\nB | 1 | a', { code: 'unknownDependency', line: 2, detail: 'a' }],
    ['A | 1 | A', { code: 'cycle', detail: 'A → A' }],
    ['A | 1 | B\nB | 2 | C\nC | 1 | A\nD | 0', { code: 'cycle', detail: 'A → B → C → A' }],
  ])('rejects invalid input %j', (source, error) => {
    expect(calculateSchedule(source)).toEqual({ ok: false, error })
  })

  it('enforces exact limits for tasks, dependencies and input length', () => {
    const chain = Array.from({ length: scheduleLimits.tasks }, (_, i) => `T${i} | ${scheduleLimits.duration}` + (i ? ` | T${i - 1}` : '')).join('\n')
    expect(schedule(chain).duration).toBe(scheduleLimits.tasks * scheduleLimits.duration)
    expect(schedule(chain).criticalPath).toHaveLength(scheduleLimits.tasks)
    expect(calculateSchedule(`${chain}\nExtra | 1`)).toEqual({ ok: false, error: { code: 'tooManyTasks' } })
    const roots = Array.from({ length: 40 }, (_, i) => `R${i}`)
    const rows = [...roots.map(root => `${root} | 1`), ...Array.from({ length: 50 }, (_, i) => `D${i} | 1 | ${roots.join(',')}`)]
    expect(schedule(rows.join('\n')).tasks).toHaveLength(90)
    rows.push('Extra | 1 | R0')
    expect(calculateSchedule(rows.join('\n'))).toEqual({ ok: false, error: { code: 'tooManyDependencies', line: 91 } })
    expect(schedule('A | 1'.padEnd(scheduleLimits.characters)).duration).toBe(1)
    expect(calculateSchedule('A | 1'.padEnd(scheduleLimits.characters + 1))).toEqual({ ok: false, error: { code: 'tooLong' } })
  })
})
