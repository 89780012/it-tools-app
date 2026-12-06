import { normalizeDecimalDigits } from './decimal-digits'

export const flexboxOptions = {
  direction: ['row', 'row-reverse', 'column', 'column-reverse'],
  wrap: ['nowrap', 'wrap', 'wrap-reverse'],
  justify: ['flex-start', 'flex-end', 'center', 'space-between', 'space-around', 'space-evenly'],
  align: ['stretch', 'flex-start', 'flex-end', 'center', 'baseline'],
} as const

type FlexboxOptions = {
  [K in keyof typeof flexboxOptions]: (typeof flexboxOptions)[K][number]
}

export const flexboxLimits = {
  gap: { min: 0, max: 64 },
  basis: { min: 16, max: 240 },
  items: { min: 1, max: 12 },
} as const

type NumericField = keyof typeof flexboxLimits
export type FlexboxInput = FlexboxOptions & Record<NumericField, string> & { grow: boolean }

export const flexboxDefaults: FlexboxInput = {
  direction: 'row', wrap: 'wrap', justify: 'flex-start', align: 'center',
  gap: '12', basis: '80', items: '5', grow: false,
}

export const flexboxExample: FlexboxInput = {
  ...flexboxDefaults, justify: 'space-between', align: 'stretch', items: '7',
}

function readInteger(input: string, field: NumericField) {
  if (input.length > 32) return undefined
  const digits = normalizeDecimalDigits(input.trim())
  if (!/^\d+$/.test(digits)) return undefined
  const value = Number(digits)
  const { min, max } = flexboxLimits[field]
  return value >= min && value <= max ? value : undefined
}

export function generateFlexbox(input: FlexboxInput) {
  const gap = readInteger(input.gap, 'gap')
  const basis = readInteger(input.basis, 'basis')
  const items = readInteger(input.items, 'items')
  if (gap === undefined || basis === undefined || items === undefined) {
    return { errors: { gap: gap === undefined, basis: basis === undefined, items: items === undefined } }
  }

  const container = {
    display: 'flex',
    flexDirection: input.direction,
    flexWrap: input.wrap,
    justifyContent: input.justify,
    alignItems: input.align,
    gap: `${gap}px`,
  }
  const item = { flex: `${input.grow ? 1 : 0} 1 ${basis}px` }
  const css = [
    '.flex-container {',
    `  display: ${container.display};`,
    `  flex-direction: ${container.flexDirection};`,
    `  flex-wrap: ${container.flexWrap};`,
    `  justify-content: ${container.justifyContent};`,
    `  align-items: ${container.alignItems};`,
    `  gap: ${container.gap};`,
    '}',
    '',
    '.flex-item {',
    `  flex: ${item.flex};`,
    '}',
    '',
  ].join('\n')
  return { container, item, items, css }
}
