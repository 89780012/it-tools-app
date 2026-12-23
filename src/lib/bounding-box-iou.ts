const scale = 1_000_000
const coordinateLimit = 1_000_000 * scale
export const boxInputLimit = 120
const decimal = /^([+-]?)(\d*)(?:\.(\d{1,6}))?$/

type Box = { xMin: number; yMin: number; xMax: number; yMax: number }
type BoxError = 'length' | 'format' | 'range' | 'edges'

function parseBox(source: string): Box | BoxError {
  if (source.length > boxInputLimit) return 'length'
  const tokens = source.trim().split(/\s*,\s*|\s+/)
  if (tokens.length !== 4) return 'format'
  const values: number[] = []
  for (const token of tokens) {
    const match = decimal.exec(token)
    if (!match || (!match[2] && !match[3])) return 'format'
    const [, sign, whole, fraction = ''] = match
    const magnitude = Number(whole + fraction.padEnd(6, '0'))
    if (magnitude > coordinateLimit) return 'range'
    values.push(sign === '-' && magnitude !== 0 ? -magnitude : magnitude)
  }
  const [xMin, yMin, xMax, yMax] = values
  return xMin < xMax && yMin < yMax ? { xMin, yMin, xMax, yMax } : 'edges'
}

function area(box: Box) {
  return BigInt(box.xMax - box.xMin) * BigInt(box.yMax - box.yMin)
}

function areaText(value: bigint) {
  // Areas are in square units, so six coordinate decimal places become twelve.
  const digits = value.toString().padStart(13, '0')
  const fraction = digits.slice(-12).replace(/0+$/, '')
  return fraction ? `${digits.slice(0, -12)}.${fraction}` : digits.slice(0, -12)
}

function unscale({ xMin, yMin, xMax, yMax }: Box): Box {
  return { xMin: xMin / scale, yMin: yMin / scale, xMax: xMax / scale, yMax: yMax / scale }
}

export type IouReport = {
  boxA: Box
  boxB: Box
  intersection: Box | null
  areaA: string
  areaB: string
  intersectionArea: string
  unionArea: string
  iou: number
}

type IouResult = { ok: true; report: IouReport } | { ok: false; field: 'a' | 'b'; error: BoxError }

export function calculateBoxIou(sourceA: string, sourceB: string): IouResult {
  const a = parseBox(sourceA)
  if (typeof a === 'string') return { ok: false, field: 'a', error: a }
  const b = parseBox(sourceB)
  if (typeof b === 'string') return { ok: false, field: 'b', error: b }

  const overlap = {
    xMin: Math.max(a.xMin, b.xMin), yMin: Math.max(a.yMin, b.yMin),
    xMax: Math.min(a.xMax, b.xMax), yMax: Math.min(a.yMax, b.yMax),
  }
  const intersection = overlap.xMin < overlap.xMax && overlap.yMin < overlap.yMax ? overlap : null
  const intersectionArea = intersection ? area(intersection) : 0n
  const areaA = area(a)
  const areaB = area(b)
  const union = areaA + areaB - intersectionArea
  return {
    ok: true,
    report: {
      boxA: unscale(a), boxB: unscale(b), intersection: intersection && unscale(intersection),
      areaA: areaText(areaA), areaB: areaText(areaB),
      intersectionArea: areaText(intersectionArea), unionArea: areaText(union),
      iou: Number(intersectionArea) / Number(union),
    },
  }
}
