import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  calculateVoltageDivider, RESISTANCE_UNITS,
  type ResistanceUnit, type VoltageDividerInput, type VoltageDividerResult,
} from '@/lib/voltage-divider-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'voltage-divider-calculator'
const initial: VoltageDividerInput = {
  supply: '', upper: { value: '', unit: 'kΩ' }, lower: { value: '', unit: 'kΩ' },
  load: { value: '', unit: 'kΩ' },
}
const example: VoltageDividerInput = {
  supply: '12', upper: { value: '10', unit: 'kΩ' }, lower: { value: '10', unit: 'kΩ' },
  load: { value: '10', unit: 'kΩ' },
}
const fields = ['supply', 'upper', 'lower', 'load'] as const
const comparison = [
  ['outputVolts', 'V'], ['unloadedVolts', 'V'], ['voltageDrop', 'V'],
] as const
const details = [
  ['supplyAmps', 'A'], ['loadAmps', 'A'], ['upperWatts', 'W'], ['lowerWatts', 'W'], ['loadWatts', 'W'],
] as const
const smallUnits = [[1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']] as const

function DividerReport({ report }: { report: Extract<VoltageDividerResult, { ok: true }>['report'] }) {
  const locale = useLocale()
  const t = useTranslations('voltageDivider')
  const standard = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 })
  const engineering = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6, notation: 'engineering' })

  function measurement(value: number | null, unit: string) {
    if (value === null) return t('noLoad')
    const scale = value > 0 && value < 1 ? smallUnits.find(([factor]) => value >= factor) : undefined
    const formatter = !scale && (value >= 100_000 || (value > 0 && value < 1e-12)) ? engineering : standard
    return <bdi dir="ltr">{formatter.format(value / (scale?.[0] ?? 1))} {scale?.[1]}{unit}</bdi>
  }

  return (
    <>
      <dl className="grid gap-2 sm:grid-cols-3">
        {comparison.map(([key, unit]) => (
          <div className="min-w-0 space-y-1 rounded-md border bg-muted/40 p-3" key={key}>
            <dt className="break-words text-sm text-muted-foreground">{t(key)}</dt>
            <dd className="wrap-anywhere text-lg font-semibold tabular-nums" data-testid={key}>
              {measurement(report[key], unit)}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="divide-y rounded-md border px-3">
        {details.map(([key, unit]) => (
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm" key={key}>
            <dt className="text-muted-foreground">{t(key)}</dt>
            <dd className="wrap-anywhere font-medium tabular-nums">{measurement(report[key], unit)}</dd>
          </div>
        ))}
      </dl>
      <Output
        value={JSON.stringify(report, null, 2)}
        filename="voltage-divider.json"
        mimeType="application/json"
        label={t('report')}
        fixedHeight
      />
    </>
  )
}

export function VoltageDividerCalculator() {
  const t = useTranslations('voltageDivider')
  const w = useTranslations('workbench')
  const [input, setInput] = useState(initial)
  const [result, setResult] = useState<VoltageDividerResult>()
  const supplyInput = useRef<HTMLInputElement>(null)
  const invalidField = result?.ok === false ? result.field : undefined
  const report = result?.ok ? result.report : undefined

  function update(next: VoltageDividerInput) {
    setInput(next)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateVoltageDivider(input)
    setResult(next)
    if (!next.ok) event.currentTarget.querySelector<HTMLInputElement>(`[name="${next.field}"]`)?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('circuit')}</p>
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const value = field === 'supply' ? input.supply : input[field].value
              const invalid = invalidField === field
              const label = t(field)
              return (
                <Field key={field} label={label} htmlFor={fieldId}>
                  <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2">
                    <Input
                      id={fieldId}
                      name={field}
                      ref={field === 'supply' ? supplyInput : undefined}
                      inputMode="decimal"
                      dir="ltr"
                      autoComplete="off"
                      maxLength={32}
                      required={field !== 'load'}
                      value={value}
                      aria-invalid={invalid || undefined}
                      aria-describedby={`${id}-hint${invalid ? ` ${fieldId}-error` : ''}`}
                      onChange={event => update(field === 'supply'
                        ? { ...input, supply: event.target.value }
                        : { ...input, [field]: { ...input[field], value: event.target.value } })}
                    />
                    {field === 'supply' ? (
                      <span className="text-center text-sm text-muted-foreground" dir="ltr">V</span>
                    ) : (
                      <select
                        aria-label={t('unit', { label })}
                        className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        value={input[field].unit}
                        dir="ltr"
                        onChange={event => update({
                          ...input, [field]: { ...input[field], unit: event.target.value as ResistanceUnit },
                        })}
                      >
                        {RESISTANCE_UNITS.map(unit => <option key={unit}>{unit}</option>)}
                      </select>
                    )}
                  </div>
                  {invalid && (
                    <div id={`${fieldId}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>
                  )}
                </Field>
              )
            })}
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => {
                update(initial)
                supplyInput.current?.focus()
              }}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className={report ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {t(report ? 'ready' : 'empty')}
          </p>
          {report && <DividerReport report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
