export const serverTimingLimits = { characters: 16_384, metrics: 100, parameters: 20 } as const

export const serverTimingExample = [
  'Server-Timing: app;dur=84.6;desc="Application", db;dur=32.5;desc="Orders, latest page"',
  'Server-Timing: cache;desc="HIT", render;dur=12.4;desc="Template rendering"',
].join('\n')

export type ServerTimingErrorCode = 'required' | 'length' | 'header' | 'syntax' | 'duration' | 'metrics' | 'parameters'
export class ServerTimingError extends Error {
  constructor(public code: ServerTimingErrorCode, public line = 0, public column = 0) {
    super(code)
    this.name = 'ServerTimingError'
  }
}

interface TimingParameter {
  name: string
  value: string
}

export interface ServerTimingMetric {
  name: string
  durationMs: number | null
  description: string | null
  parameters: TimingParameter[]
}

const header = /^[ \t]*Server-Timing:/i
const control = /[\x00-\x08\x0a-\x1f\x7f-\x9f\uD800-\uDFFF]/u
const decimal = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/

function parseLine(source: string, line: number, start: number, metrics: ServerTimingMetric[]) {
  const invalid = source.search(control)
  if (invalid >= 0) throw new ServerTimingError('syntax', line, invalid + 1)

  let position = start
  const token = /[!#$%&'*+.^_`|~0-9A-Za-z-]+/y
  const fail = (code: ServerTimingErrorCode = 'syntax', at = position): never => {
    throw new ServerTimingError(code, line, at + 1)
  }
  const skipSpaces = () => {
    while (source[position] === ' ' || source[position] === '\t') position++
  }
  const readToken = () => {
    token.lastIndex = position
    const match = token.exec(source)
    if (!match) return fail()
    position = token.lastIndex
    return match[0]
  }
  const readValue = () => {
    if (source[position] !== '"') return readToken()
    const openingQuote = position++
    let value = ''
    while (position < source.length) {
      const char = source[position++]
      if (char === '"') return value
      if (char === '\\') {
        if (position === source.length) return fail('syntax', openingQuote)
        value += source[position++]
      } else {
        value += char
      }
    }
    return fail('syntax', openingQuote)
  }

  skipSpaces()
  if (position === source.length) fail()
  while (position < source.length) {
    // HTTP list fields may contain empty members between commas.
    if (source[position] === ',') {
      position++
      skipSpaces()
      continue
    }
    if (metrics.length === serverTimingLimits.metrics) fail('metrics')
    const name = readToken()
    skipSpaces()
    const parameters: TimingParameter[] = []
    let durationMs: number | null = null
    let description: string | null = null
    while (source[position] === ';') {
      position++
      skipSpaces()
      if (parameters.length === serverTimingLimits.parameters) fail('parameters')
      const paramName = readToken()
      skipSpaces()
      if (source[position] !== '=') fail()
      position++
      skipSpaces()
      const valuePosition = position
      const value = readValue()
      if (paramName === 'dur' && durationMs === null) {
        const duration = Number(value)
        // Avoid reporting a nonzero duration as an explicit zero on underflow.
        const underflow = duration === 0 && /[1-9]/.test(value.split(/[eE]/, 1)[0])
        if (!decimal.test(value) || !Number.isFinite(duration) || underflow) fail('duration', valuePosition)
        durationMs = duration
      }
      if (paramName === 'desc' && description === null) description = value
      parameters.push({ name: paramName, value })
      skipSpaces()
    }
    metrics.push({ name, durationMs, description, parameters })
    if (position < source.length && source[position] !== ',') fail()
  }
}

export function parseServerTiming(input: string): ServerTimingMetric[] {
  if (input.length > serverTimingLimits.characters) throw new ServerTimingError('length')
  const lines = input.split(/\r?\n/).map((source, index) => ({ source, line: index + 1 }))
    .filter(({ source }) => /[^ \t]/.test(source))
  const metrics: ServerTimingMetric[] = []
  for (const { source, line } of lines) {
    const prefix = header.exec(source)
    if (!prefix && lines.length > 1) throw new ServerTimingError('header', line, 1)
    parseLine(source, line, prefix?.[0].length ?? 0, metrics)
  }
  if (!metrics.length) throw new ServerTimingError('required')
  return metrics
}
