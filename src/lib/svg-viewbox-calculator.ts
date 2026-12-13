const numberSource = '[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?'
const whitespace = '[ \\t\\r\\n]'
const separator = `(?:${whitespace}*,${whitespace}*|${whitespace}+)`
const numberPattern = new RegExp(`^${whitespace}*(${numberSource})${whitespace}*$`)
const viewBoxPattern = new RegExp(
  `^${whitespace}*${Array(4).fill(`(${numberSource})`).join(separator)}${whitespace}*$`,
)

export const svgViewBoxInputLimit = 120
export const svgFitModes = ['meet', 'slice', 'none'] as const
export const svgAlignments = [
  'xMinYMin', 'xMidYMin', 'xMaxYMin',
  'xMinYMid', 'xMidYMid', 'xMaxYMid',
  'xMinYMax', 'xMidYMax', 'xMaxYMax',
] as const

export type SvgViewBoxInput = {
  viewBox: string
  width: string
  height: string
  fit: (typeof svgFitModes)[number]
  alignment: (typeof svgAlignments)[number]
}

type Size = { width: number; height: number }
type Rectangle = Size & { x: number; y: number }
type FitReport = {
  viewport: Size
  viewBox: Rectangle
  preserveAspectRatio: string
  matrix: [a: number, b: 0, c: 0, d: number, e: number, f: number]
  visibleViewBox: Rectangle
}

type FitResult =
  | { ok: true; report: FitReport; preview: Rectangle }
  | { ok: false; field: 'viewBox' | 'width' | 'height'; error: 'syntax' | 'bounds' | 'size' }

function validSize(value: number) {
  return value >= 0.01 && value <= 1_000_000
}

function parseSize(value: string) {
  if (value.length > svgViewBoxInputLimit) return NaN
  return Number(numberPattern.exec(value)?.[1])
}

function projectAxis(origin: number, length: number, viewport: number, scale: number, align: number) {
  const rendered = length * scale
  const offset = (viewport - rendered) * align
  return {
    translation: offset - origin * scale,
    sourceStart: origin + Math.max(0, -offset) / scale,
    sourceLength: Math.min(length, viewport / scale),
    offset,
    rendered,
  }
}

export function calculateSvgViewBox(input: SvgViewBoxInput): FitResult {
  const match = input.viewBox.length <= svgViewBoxInputLimit && viewBoxPattern.exec(input.viewBox)
  if (!match) return { ok: false, field: 'viewBox', error: 'syntax' }
  const [x, y, width, height] = match.slice(1).map(Number)
  if (!(Math.abs(x) <= 1_000_000 && Math.abs(y) <= 1_000_000 && validSize(width) && validSize(height))) {
    return { ok: false, field: 'viewBox', error: 'bounds' }
  }
  const viewport = { width: parseSize(input.width), height: parseSize(input.height) }
  if (!validSize(viewport.width)) return { ok: false, field: 'width', error: 'size' }
  if (!validSize(viewport.height)) return { ok: false, field: 'height', error: 'size' }

  const ratioX = viewport.width / width
  const ratioY = viewport.height / height
  const uniform = input.fit === 'meet' ? Math.min(ratioX, ratioY) : Math.max(ratioX, ratioY)
  const scaleX = input.fit === 'none' ? ratioX : uniform
  const scaleY = input.fit === 'none' ? ratioY : uniform
  const alignmentIndex = input.fit === 'none' ? 0 : svgAlignments.indexOf(input.alignment)
  const horizontal = projectAxis(x, width, viewport.width, scaleX, (alignmentIndex % 3) / 2)
  const vertical = projectAxis(y, height, viewport.height, scaleY, Math.floor(alignmentIndex / 3) / 2)

  return {
    ok: true,
    report: {
      viewport,
      viewBox: { x, y, width, height },
      preserveAspectRatio: input.fit === 'none' ? 'none' : `${input.alignment} ${input.fit}`,
      matrix: [scaleX, 0, 0, scaleY, horizontal.translation, vertical.translation],
      visibleViewBox: {
        x: horizontal.sourceStart, y: vertical.sourceStart,
        width: horizontal.sourceLength, height: vertical.sourceLength,
      },
    },
    preview: {
      x: horizontal.offset, y: vertical.offset,
      width: horizontal.rendered, height: vertical.rendered,
    },
  }
}
