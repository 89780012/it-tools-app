import { normalizeDecimalDigits } from './decimal-digits'

const maxLength = 100_000
const maxLines = 2_000
const minMagnitude = 1e-12
const maxMagnitude = 1e12
const decimal = /^[+-]?(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i

interface Observation {
  line: number
  x: number
  y: number
}

export interface RegressionReport {
  pointCount: number
  slope: number
  intercept: number
  rSquared: number | null
  observations: (Observation & { fittedY: number; residual: number })[]
}

export type RegressionResult =
  | { ok: true; report: RegressionReport }
  | { ok: false; error: 'length' | 'lines' | 'tooFew' | 'constantX' }
  | { ok: false; error: 'pair' | 'number' | 'magnitude'; line: number }

function readCoordinate(text: string): { value: number } | { error: 'number' | 'magnitude' } {
  const normalized = normalizeDecimalDigits(text)
    .replace(/[٫．]/g, '.')
    .replace(/[−－]/g, '-')
    .replace(/＋/g, '+')
  const match = decimal.exec(normalized)
  if (!match) return { error: 'number' }

  const value = Number(normalized)
  const magnitude = Math.abs(value)
  if (magnitude > maxMagnitude || (magnitude < minMagnitude && /[1-9]/.test(match[1]))) {
    return { error: 'magnitude' }
  }
  return { value: value || 0 }
}

// Preserve small terms when a sum mixes large opposite-signed values.
function sum(values: number[]) {
  let total = 0
  let correction = 0
  for (const value of values) {
    const next = total + value
    correction += Math.abs(total) >= Math.abs(value) ? (total - next) + value : (value - next) + total
    total = next
  }
  return total + correction
}

export function calculateLinearRegression(input: string): RegressionResult {
  if (input.length > maxLength) return { ok: false, error: 'length' }
  const lines = input.split(/\r\n|[\r\n]/)
  if (lines.length > maxLines) return { ok: false, error: 'lines' }

  const points: Observation[] = []
  for (const [index, source] of lines.entries()) {
    const text = source.trim()
    if (!text) continue
    const line = index + 1
    const delimiter = /[,;،؛，；]/u.test(text) ? /[,;،؛，；]/u : /[ \t]+/
    const tokens = text.split(delimiter).map(token => token.trim())
    if (tokens.length !== 2 || tokens.some(token => !token)) return { ok: false, error: 'pair', line }

    const x = readCoordinate(tokens[0])
    if ('error' in x) return { ok: false, error: x.error, line }
    const y = readCoordinate(tokens[1])
    if ('error' in y) return { ok: false, error: y.error, line }
    points.push({ line, x: x.value, y: y.value })
  }
  if (points.length < 2) return { ok: false, error: 'tooFew' }

  // Subtract a common offset when the values are close enough to preserve
  // their differences exactly. For widely spread data, sum the original values.
  const first = points[0]
  const near = (value: number, reference: number) => Math.abs(value - reference) <= Math.abs(reference) / 2
  const originX = points.every(point => near(point.x, first.x)) ? first.x : 0
  const originY = points.every(point => near(point.y, first.y)) ? first.y : 0
  const xMeanDelta = sum(points.map(point => point.x - originX)) / points.length
  const yMeanDelta = sum(points.map(point => point.y - originY)) / points.length
  const centered = points.map(point => ({
    x: (point.x - originX) - xMeanDelta,
    y: (point.y - originY) - yMeanDelta,
  }))
  const xx = sum(centered.map(point => point.x ** 2))
  if (xx === 0) return { ok: false, error: 'constantX' }
  const yy = sum(centered.map(point => point.y ** 2))
  const xy = sum(centered.map(point => point.x * point.y))
  const slope = xy / xx
  const intercept = (originY - slope * originX) + (yMeanDelta - slope * xMeanDelta)
  const rSquared = yy === 0 ? null : Math.min(1, xy ** 2 / (xx * yy))

  return {
    ok: true,
    report: {
      pointCount: points.length,
      slope,
      intercept,
      rSquared,
      observations: points.map((point, index) => {
        const fittedDelta = slope * centered[index].x
        return { ...point, fittedY: originY + (yMeanDelta + fittedDelta), residual: centered[index].y - fittedDelta }
      }),
    },
  }
}
