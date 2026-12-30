import { orderDependencyGraph } from './dependency-sorter'

export const scheduleLimits = { characters: 50_000, tasks: 200, dependencies: 2_000, name: 80, duration: 1_000_000 }
export const scheduleExample = `Design | 2.5
API | 4 | Design
Interface | 3 | Design
QA | 2 | API, Interface
Release | 0 | QA
Release notes | 1 | Design`

type Task = { line: number; name: string; duration: number; prerequisites: string[] }
type ScheduleError =
  | { code: 'empty' | 'tooLong' | 'tooManyTasks' }
  | { code: 'row' | 'duration' | 'tooManyDependencies'; line: number }
  | { code: 'duplicateTask' | 'duplicateDependency' | 'unknownDependency'; line: number; detail: string }
  | { code: 'cycle'; detail: string }

export type ScheduleReport = {
  duration: number
  criticalPath: string[]
  tasks: {
    name: string
    duration: number
    prerequisites: string[]
    earliestStart: number
    earliestFinish: number
    latestStart: number
    latestFinish: number
    totalFloat: number
    critical: boolean
  }[]
}

function failure(error: ScheduleError) {
  return { ok: false as const, error }
}

function validName(name: string) {
  return name.length > 0 && name.length <= scheduleLimits.name && !/[,\x00-\x1f\x7f-\x9f]/.test(name)
}

export function calculateSchedule(source: string): { ok: true; report: ScheduleReport } | ReturnType<typeof failure> {
  if (source.length > scheduleLimits.characters) return failure({ code: 'tooLong' })
  const lines = source.split(/\r\n?|\n/)
  const tasks = new Map<string, Task>()
  let dependencyCount = 0
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim()) continue
    const line = index + 1
    if (tasks.size === scheduleLimits.tasks) return failure({ code: 'tooManyTasks' })
    const fields = raw.split('|').map(field => field.trim())
    const [name, durationText, dependencyText] = fields
    const prerequisites = dependencyText ? dependencyText.split(',').map(dep => dep.trim()) : []
    if (fields.length < 2 || fields.length > 3 || !validName(name) || prerequisites.some(dep => !validName(dep))) {
      return failure({ code: 'row', line })
    }
    if (tasks.has(name)) return failure({ code: 'duplicateTask', line, detail: name })
    if (!/^\d+(?:\.\d{1,2})?$/.test(durationText) || Number(durationText) > scheduleLimits.duration) {
      return failure({ code: 'duration', line })
    }
    dependencyCount += prerequisites.length
    if (dependencyCount > scheduleLimits.dependencies) return failure({ code: 'tooManyDependencies', line })
    const unique = new Set<string>()
    for (const dep of prerequisites) {
      if (unique.has(dep)) return failure({ code: 'duplicateDependency', line, detail: dep })
      unique.add(dep)
    }
    const [whole, fraction = ''] = durationText.split('.')
    const duration = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
    tasks.set(name, { line, name, duration, prerequisites })
  }
  if (tasks.size === 0) return failure({ code: 'empty' })

  const referenced = new Set<string>()
  for (const task of tasks.values()) {
    for (const dep of task.prerequisites) {
      if (!tasks.has(dep)) return failure({ code: 'unknownDependency', line: task.line, detail: dep })
      referenced.add(dep)
    }
  }
  const graph = new Map([...tasks.values()].map(task => [task.name, task.prerequisites]))
  const { order, cycle } = orderDependencyGraph(graph)
  if (!order) return failure({ code: 'cycle', detail: cycle!.join(' → ') })

  // The forward pass uses hundredths so tied paths and zero float are exact.
  const earliest = new Map<string, { start: number; finish: number; predecessor: string | undefined }>()
  let projectFinish = 0
  let terminal: string | undefined
  for (const name of order) {
    const task = tasks.get(name)!
    let start = 0
    let predecessor: string | undefined
    for (const dep of task.prerequisites) {
      const finish = earliest.get(dep)!.finish
      if (predecessor === undefined || finish > start) {
        start = finish
        predecessor = dep
      }
    }
    const finish = start + task.duration
    earliest.set(name, { start, finish, predecessor })
    if (!referenced.has(name) && (terminal === undefined || finish > projectFinish)) {
      terminal = name
      projectFinish = finish
    }
  }

  const latestFinishes = new Map<string, number>()
  const results: ScheduleReport['tasks'] = []
  for (const name of order.reverse()) {
    const task = tasks.get(name)!
    const { start, finish } = earliest.get(name)!
    const latestFinish = latestFinishes.get(name) ?? projectFinish
    const latestStart = latestFinish - task.duration
    const totalFloat = latestStart - start
    for (const dep of task.prerequisites) {
      latestFinishes.set(dep, Math.min(latestFinishes.get(dep) ?? projectFinish, latestStart))
    }
    results.push({ name, duration: task.duration / 100, prerequisites: task.prerequisites,
      earliestStart: start / 100, earliestFinish: finish / 100,
      latestStart: latestStart / 100, latestFinish: latestFinish / 100, totalFloat: totalFloat / 100,
      critical: totalFloat === 0 })
  }

  const criticalPath: string[] = []
  for (let name = terminal; name !== undefined; name = earliest.get(name)!.predecessor) {
    criticalPath.push(name)
  }
  return { ok: true, report: { duration: projectFinish / 100, criticalPath: criticalPath.reverse(), tasks: results.reverse() } }
}
