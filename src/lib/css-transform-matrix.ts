export type Matrix2D = readonly [number, number, number, number, number, number]
type Point2D = readonly [number, number]
type ErrorCode = 'empty' | 'length' | 'syntax' | 'function' | 'arguments' | 'overflow' | 'point' | 'pointOverflow'

export class CssTransformError extends Error {
  constructor(readonly code: ErrorCode, readonly position = 1) {
    super(code)
  }
}

const identity: Matrix2D = [1, 0, 0, 1, 0, 0]
const numberAndUnit = /^([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)([a-z]*)$/i
const trimCss = (value: string) => value.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '')
const angleUnits: Record<string, number> = { deg: 360, rad: 2 * Math.PI, grad: 400, turn: 1 }

function multiply(left: Matrix2D, right: Matrix2D): Matrix2D {
  const [leftA, leftB, leftC, leftD, leftX, leftY] = left
  const [rightA, rightB, rightC, rightD, rightX, rightY] = right
  return [
    leftA * rightA + leftC * rightB,
    leftB * rightA + leftD * rightB,
    leftA * rightC + leftC * rightD,
    leftB * rightC + leftD * rightD,
    leftA * rightX + leftC * rightY + leftX,
    leftB * rightX + leftD * rightY + leftY,
  ]
}

function sinCos(turns: number): Point2D {
  if (turns === 0) return [0, 1]
  if (turns === 0.25 || turns === -0.75) return [1, 0]
  if (turns === -0.25 || turns === 0.75) return [-1, 0]
  if (Math.abs(turns) === 0.5) return [0, -1]
  const radians = turns * (2 * Math.PI)
  return [Math.sin(radians), Math.cos(radians)]
}

function functionMatrix(name: string, args: string[], position: number): Matrix2D {
  function arity(min: number, max = min) {
    if (args.length < min || args.length > max) throw new CssTransformError('arguments', position)
  }

  function read(index: number, kind: 'number' | 'length' | 'angle') {
    const parts = numberAndUnit.exec(args[index])
    if (!parts) throw new CssTransformError('arguments', position)
    const value = Number(parts[1]), unit = parts[2].toLowerCase()
    if (!Number.isFinite(value)) throw new CssTransformError('overflow', position)
    if (kind === 'number' && !unit) return value
    if (kind === 'length' && (unit === 'px' || (!unit && value === 0))) return value
    if (kind === 'angle') {
      if (!unit && value === 0) return 0
      if (Object.hasOwn(angleUnits, unit)) {
        const period = angleUnits[unit]
        return (value % period) / period
      }
    }
    throw new CssTransformError('arguments', position)
  }

  function tangent(index: number) {
    const [sine, cosine] = sinCos(read(index, 'angle'))
    return sine / cosine
  }

  switch (name) {
    case 'matrix':
      arity(6)
      return [read(0, 'number'), read(1, 'number'), read(2, 'number'), read(3, 'number'), read(4, 'number'), read(5, 'number')]
    case 'translate':
      arity(1, 2)
      return [1, 0, 0, 1, read(0, 'length'), args.length === 2 ? read(1, 'length') : 0]
    case 'translatex':
      arity(1)
      return [1, 0, 0, 1, read(0, 'length'), 0]
    case 'translatey':
      arity(1)
      return [1, 0, 0, 1, 0, read(0, 'length')]
    case 'scale': {
      arity(1, 2)
      const horizontal = read(0, 'number')
      return [horizontal, 0, 0, args.length === 2 ? read(1, 'number') : horizontal, 0, 0]
    }
    case 'scalex':
      arity(1)
      return [read(0, 'number'), 0, 0, 1, 0, 0]
    case 'scaley':
      arity(1)
      return [1, 0, 0, read(0, 'number'), 0, 0]
    case 'rotate': {
      arity(1)
      const [sine, cosine] = sinCos(read(0, 'angle'))
      return [cosine, sine, -sine, cosine, 0, 0]
    }
    case 'skew':
      arity(1, 2)
      return [1, args.length === 2 ? tangent(1) : 0, tangent(0), 1, 0, 0]
    case 'skewx':
      arity(1)
      return [1, 0, tangent(0), 1, 0, 0]
    case 'skewy':
      arity(1)
      return [1, tangent(0), 0, 1, 0, 0]
    default:
      throw new CssTransformError('function', position)
  }
}

export function parseCssTransform(source: string): Matrix2D {
  if (source.length > 12_000) throw new CssTransformError('length')
  const leadingSpace = /^[\t\n\f\r ]*/.exec(source)![0].length
  if (leadingSpace === source.length) throw new CssTransformError('empty')
  if (trimCss(source).toLowerCase() === 'none') return identity

  const transform = /([a-z][a-z0-9]*)\(([^()]*)\)[\t\n\f\r ]*/iy
  let matrix = identity
  transform.lastIndex = leadingSpace
  while (transform.lastIndex < source.length) {
    const position = transform.lastIndex + 1
    const match = transform.exec(source)
    if (!match) throw new CssTransformError('syntax', position)
    const next = functionMatrix(match[1].toLowerCase(), match[2].split(',').map(trimCss), position)
    if (!next.every(Number.isFinite)) throw new CssTransformError('overflow', position)
    matrix = multiply(matrix, next)
    if (!matrix.every(Number.isFinite)) throw new CssTransformError('overflow', position)
  }
  return matrix
}

export function parseTransformPoint(source: string): Point2D | undefined {
  if (source.length > 200) throw new CssTransformError('point')
  if (!trimCss(source)) return undefined
  const values = source.split(',').map(trimCss)
  if (values.length !== 2) throw new CssTransformError('point')
  function parseCoordinate(raw: string) {
    const parts = numberAndUnit.exec(raw)
    if (!parts || parts[2] || !Number.isFinite(Number(parts[1]))) throw new CssTransformError('point')
    return Number(parts[1])
  }
  return [parseCoordinate(values[0]), parseCoordinate(values[1])]
}

export function applyCssTransform(matrix: Matrix2D, point: Point2D): Point2D {
  const [horizontalScale, verticalShear, horizontalShear, verticalScale, horizontalOffset, verticalOffset] = matrix
  const [pointX, pointY] = point
  const mapped: Point2D = [
    horizontalScale * pointX + horizontalShear * pointY + horizontalOffset,
    verticalShear * pointX + verticalScale * pointY + verticalOffset,
  ]
  if (!mapped.every(Number.isFinite)) throw new CssTransformError('pointOverflow')
  return mapped
}

export function formatCssMatrix(matrix: Matrix2D): string {
  return `matrix(${matrix.join(', ')})`
}
