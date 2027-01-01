const maxPathLength = 12_000
const maxArgument = 1_000_000
const maxIntervals = 100
const svgNamespace = 'http://www.w3.org/2000/svg'

const commandSizes: Readonly<Record<string, number>> = {
  M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0,
}
const commandPattern = /^[MmLlHhVvCcSsQqTtAaZz]$/
const whitespacePattern = /[ \t\r\n]/y
const numberPattern = /[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?/y

type InputError =
  | { code: 'empty' | 'tooLong'; field: 'path' }
  | { code: 'syntax' | 'range'; field: 'path'; position: number }
  | { code: 'intervals'; field: 'intervals' }

type PathInput = { path: string; intervals: number }
type ValidatedInput = { ok: true; input: PathInput } | { ok: false; error: InputError }

export type SvgPathReport = {
  totalLength: number
  samples: { distance: number; x: number; y: number }[]
}

export function validateSvgPath(source: string, intervalText: string): ValidatedInput {
  if (source.length > maxPathLength) return { ok: false, error: { code: 'tooLong', field: 'path' } }
  let cursor = 0
  function skipWhitespace() {
    whitespacePattern.lastIndex = cursor
    while (whitespacePattern.test(source)) cursor++
  }
  const syntaxError = (): ValidatedInput =>
    ({ ok: false, error: { code: 'syntax', field: 'path', position: cursor + 1 } })

  skipWhitespace()
  if (cursor === source.length) return { ok: false, error: { code: 'empty', field: 'path' } }
  if (source[cursor] !== 'M' && source[cursor] !== 'm') return syntaxError()

  let command = ''
  const tokens: string[] = []
  while (cursor < source.length) {
    const explicitCommand = commandPattern.test(source[cursor])
    if (explicitCommand) {
      command = source[cursor++]
      tokens.push(command)
    } else if (!command) {
      return syntaxError()
    }
    const upper = command.toUpperCase()
    for (let argument = 0; argument < commandSizes[upper]; argument++) {
      skipWhitespace()
      if ((!explicitCommand || argument > 0) && source[cursor] === ',') {
        cursor++
        skipWhitespace()
      }
      if (upper === 'A' && (argument === 3 || argument === 4)) {
        const flag = source[cursor]
        if (flag !== '0' && flag !== '1') return syntaxError()
        tokens.push(flag)
        cursor++
      } else {
        numberPattern.lastIndex = cursor
        const match = numberPattern.exec(source)
        if (!match) return syntaxError()
        const value = Number(match[0])
        if (!Number.isFinite(value) || Math.abs(value) > maxArgument) {
          return { ok: false, error: { code: 'range', field: 'path', position: cursor + 1 } }
        }
        tokens.push(String(value))
        cursor = numberPattern.lastIndex
      }
    }
    // A close command cannot be followed by implicit arguments. Additional
    // pairs after M/m remain in the same group and render as lines.
    if (upper === 'Z') command = ''
    skipWhitespace()
  }

  const intervalValue = intervalText.trim()
  const intervals = Number(intervalValue)
  if (!/^[0-9]{1,3}$/.test(intervalValue) || intervals < 1 || intervals > maxIntervals) {
    return { ok: false, error: { code: 'intervals', field: 'intervals' } }
  }
  return { ok: true, input: { path: tokens.join(' '), intervals } }
}

export function measureSvgPath({ path, intervals }: PathInput) {
  const svg = document.createElementNS(svgNamespace, 'svg')
  const geometry = document.createElementNS(svgNamespace, 'path')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;visibility:hidden;pointer-events:none'
  geometry.setAttribute('d', path)
  svg.append(geometry)
  // A connected, rendered geometry element gives browsers a box to measure.
  document.body.append(svg)
  try {
    const totalLength = geometry.getTotalLength()
    const { x, y, width, height } = geometry.getBBox()
    if (![totalLength, x, y, width, height].every(Number.isFinite)) return null
    const samples: SvgPathReport['samples'] = []
    const lastIndex = totalLength === 0 ? 0 : intervals
    for (let index = 0; index <= lastIndex; index++) {
      const distance = totalLength * (index / intervals)
      const point = geometry.getPointAtLength(distance)
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null
      samples.push({ distance, x: point.x, y: point.y })
    }
    return { report: { totalLength, samples }, bounds: { x, y, width, height } }
  } catch {
    return null
  } finally {
    svg.remove()
  }
}
