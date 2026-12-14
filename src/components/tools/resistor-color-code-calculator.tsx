import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  bandColors, bandCounts, bandRoles, decodeResistorBands, type BandCount, type BandRole, type BandSelection,
} from '@/lib/resistor-color-code-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'resistor-color-code-calculator'
const example: BandSelection = {
  first: 'brown', second: 'black', third: 'black', multiplier: 'red', tolerance: 'brown', temperature: 'brown',
}
const swatches: Record<string, string> = {
  black: '#1b1b1b', brown: '#804522', red: '#c62529', orange: '#e87821', yellow: '#f2cb36',
  green: '#23834a', blue: '#2563c1', violet: '#8a4bb0', gray: '#787777', white: '#fafafa',
  gold: '#b38a2d', silver: '#b3bac0',
}
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const measurements = [
  ['nominalOhms', 'Ω'], ['tolerancePercent', '%'], ['minimumOhms', 'Ω'], ['maximumOhms', 'Ω'],
  ['temperatureCoefficientPpmPerC', 'ppm/°C'],
] as const

export function ResistorColorCodeCalculator() {
  const t = useTranslations('resistorColorCode')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 })
  const [count, setCount] = useState<BandCount>(4)
  const [colors, setColors] = useState<BandSelection>({})
  const [result, setResult] = useState<ReturnType<typeof decodeResistorBands>>()
  const countInput = useRef<HTMLSelectElement>(null)
  const roles = bandRoles[count]
  const invalid = result?.ok === false ? result.field : undefined
  const report = result?.ok ? result.report : undefined

  function update(bands: BandSelection) {
    setColors(bands)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = decodeResistorBands(count, colors)
    setResult(calculation)
    if (!calculation.ok) {
      const control = event.currentTarget.elements.namedItem(calculation.field)
      if (control instanceof HTMLElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field htmlFor={`${id}-count`} label={t('count')}>
              <select
                id={`${id}-count`}
                ref={countInput}
                className={selectClass}
                value={count}
                onChange={event => {
                  setCount(Number(event.target.value) as BandCount)
                  setResult(undefined)
                }}
              >
                {bandCounts.map(value => <option key={value} value={value}>{format.format(value)}</option>)}
              </select>
            </Field>
            <div aria-hidden="true" dir="ltr" className="mx-auto flex w-full max-w-64 items-center">
              <span className="h-1 flex-1 bg-muted-foreground" />
              <div className="flex h-10 items-stretch gap-2 overflow-hidden rounded-xl border border-black/30 bg-[#e3cdad] px-3">
                {roles.map(role => (
                  <span key={role} style={{ backgroundColor: swatches[colors[role] ?? ''] }}
                    className="w-2.5 border-x border-black/25" />
                ))}
              </div>
              <span className="h-1 flex-1 bg-muted-foreground" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {roles.map((role: BandRole) => {
                const fieldId = `${id}-${role}`
                return (
                  <Field key={role} htmlFor={fieldId} label={t(`roles.${role}`)}>
                    <select
                      id={fieldId}
                      name={role}
                      className={selectClass}
                      required
                      value={colors[role] ?? ''}
                      aria-invalid={invalid === role || undefined}
                      aria-describedby={invalid === role ? `${fieldId}-error` : undefined}
                      onChange={event => update({ ...colors, [role]: event.target.value })}
                    >
                      <option value="">{t('choose')}</option>
                      {bandColors[role].map(color => <option key={color} value={color}>{t(`colors.${color}`)}</option>)}
                    </select>
                    {invalid === role && <div id={`${fieldId}-error`}><ErrorMessage>{t('missing')}</ErrorMessage></div>}
                  </Field>
                )
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('decode')}</Button>
              <Button type="button" variant="outline" onClick={() => update(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => {
                setCount(4)
                update({})
                countInput.current?.focus()
              }}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className={report ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {t(report ? 'ready' : 'empty')}
          </p>
          {report && (
            <>
              <dl className="divide-y rounded-md border px-3">
                {measurements.map(([key, unit]) => {
                  const value = report[key]
                  return value !== null && (
                    <div key={key} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
                      <dt className="text-muted-foreground">{t(key)}</dt>
                      <dd className="font-medium tabular-nums"><bdi dir="ltr" data-testid={key}>
                        {key === 'tolerancePercent' && '±'}{format.format(value)} {unit}
                      </bdi></dd>
                    </div>
                  )
                })}
              </dl>
              <Output value={JSON.stringify(report, null, 2)} filename="resistor-color-code.json"
                mimeType="application/json" label={t('report')} fixedHeight />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
