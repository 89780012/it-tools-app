import { describe, expect, it } from 'vitest'
import { flexboxDefaults, flexboxExample, generateFlexbox, type FlexboxInput } from '../css-flexbox-generator'

describe('generateFlexbox', () => {
  it('exports container and child declarations that match the preview styles', () => {
    const output = generateFlexbox({
      ...flexboxExample, direction: 'column-reverse', wrap: 'wrap-reverse',
      justify: 'space-evenly', align: 'baseline', gap: '8', basis: '72', grow: true,
    })
    expect(output.container).toEqual({
      display: 'flex', flexDirection: 'column-reverse', flexWrap: 'wrap-reverse',
      justifyContent: 'space-evenly', alignItems: 'baseline', gap: '8px',
    })
    expect(output.item).toEqual({ flex: '1 1 72px' })
    expect(output.items).toBe(7)
    expect(output.css).toBe([
      '.flex-container {',
      '  display: flex;',
      '  flex-direction: column-reverse;',
      '  flex-wrap: wrap-reverse;',
      '  justify-content: space-evenly;',
      '  align-items: baseline;',
      '  gap: 8px;',
      '}',
      '',
      '.flex-item {',
      '  flex: 1 1 72px;',
      '}',
      '',
    ].join('\n'))
  })

  it.each([
    [' \u0660 ', '१६', '１', '0px', '0 1 16px', 1],
    ['۶۴', '２４０', '०१२', '64px', '0 1 240px', 12],
  ])('normalizes digits and accepts the endpoints (%s, %s, %s)', (gap, basis, items, expectedGap, expectedFlex, count) => {
    const output = generateFlexbox({ ...flexboxDefaults, gap, basis, items })
    expect(output.container?.gap).toBe(expectedGap)
    expect(output.item?.flex).toBe(expectedFlex)
    expect(output.items).toBe(count)
  })

  const invalidCases: [keyof Pick<FlexboxInput, 'gap' | 'basis' | 'items'>, string][] = [
    ['gap', '65'], ['gap', '-1'], ['gap', '1e1'], ['gap', '12px'],
    ['basis', '15'], ['basis', '241'], ['basis', '80.5'], ['basis', ' '],
    ['items', '0'], ['items', '13'], ['items', '0xC'], ['items', '0'.repeat(32) + '1'],
  ]
  it.each(invalidCases)('rejects invalid %s value %j without producing partial CSS', (field, value) => {
    expect(generateFlexbox({ ...flexboxDefaults, [field]: value })).toEqual({
      errors: { gap: field === 'gap', basis: field === 'basis', items: field === 'items' },
    })
  })

  it('reports all invalid fields and omits the preview', () => {
    expect(generateFlexbox({ ...flexboxDefaults, gap: '', basis: '', items: '' })).toEqual({
      errors: { gap: true, basis: true, items: true },
    })
  })
})
