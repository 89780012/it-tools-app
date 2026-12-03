export const MAX_RESOLUTION = 100_000
export const MIN_DIAGONAL = 0.1
export const MAX_DIAGONAL = 1000

const decimalDigits = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९']

function normalizeNumber(input: string): string {
  return input.trim().replace(/[٠-٩۰-۹०-९]/g, digit =>
    String(decimalDigits.find(alphabet => alphabet.includes(digit))!.indexOf(digit)),
  ).replace(/[٫,]/g, '.')
}

export type ScreenInput = { width: string; height: string; diagonal: string }

export type ScreenMetrics = {
  width: number
  height: number
  diagonal: number
  density: number
  pitch: number
  activeWidth: number
  activeHeight: number
}

export function calculateScreenDensity(input: ScreenInput):
  | { ok: true; metrics: ScreenMetrics }
  | { ok: false; field: keyof ScreenInput } {
  const resolution = { width: 0, height: 0 }
  for (const field of ['width', 'height'] as const) {
    const text = normalizeNumber(input[field])
    const dimension = Number(text)
    if (!/^[0-9]{1,6}$/.test(text) || dimension < 1 || dimension > MAX_RESOLUTION) {
      return { ok: false, field }
    }
    resolution[field] = dimension
  }
  const { width, height } = resolution

  const diagonalText = normalizeNumber(input.diagonal)
  const diagonal = Number(diagonalText)
  if (!/^(?:[0-9]{1,4}(?:\.[0-9]{1,3})?|\.[0-9]{1,3})$/.test(diagonalText)
    || diagonal < MIN_DIAGONAL || diagonal > MAX_DIAGONAL) {
    return { ok: false, field: 'diagonal' }
  }

  const density = Math.hypot(width, height) / diagonal
  return {
    ok: true,
    metrics: {
      width, height, diagonal, density,
      pitch: 25.4 / density,
      activeWidth: width * 2.54 / density,
      activeHeight: height * 2.54 / density,
    },
  }
}
