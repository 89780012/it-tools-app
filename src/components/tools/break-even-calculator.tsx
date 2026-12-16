import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { breakEvenExample, breakEvenFields, calculateBreakEven, type BreakEvenInputs } from '@/lib/break-even-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'break-even-calculator'
const emptyInputs: BreakEvenInputs = { fixedCosts: '', sellingPrice: '', variableCost: '', targetProfit: '' }
type Result = ReturnType<typeof calculateBreakEven>
type Report = Extract<Result, { ok: true }>['report']

function ResultDetails({ report }: { report: Report }) {
  const t = useTranslations('breakEven')
  const locale = useLocale()
  const integer = new Intl.NumberFormat(locale)
  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fractionDigits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })

  function money(value: string) {
    const [whole, fraction] = value.split('.')
    // Format the whole and fractional parts separately to preserve all digits in large totals.
    return amount.formatToParts(whole === '-0' ? -0 : BigInt(whole))
      .map(part => part.type === 'fraction' ? fractionDigits.format(Number(fraction)) : part.value)
      .join('')
  }

  function milestone(title: string, result: Report['breakEven'], target?: string) {
    const metrics = []
    if (target !== undefined) metrics.push([t('requestedProfit'), money(target)])
    if (result) {
      metrics.push(
        [t('units'), integer.format(BigInt(result.minimumUnits))],
        [t('revenue'), money(result.revenue)],
        [t('profit'), money(result.profit)],
      )
    }
    return (
      <section className="space-y-2 rounded-md border bg-muted/30 p-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        {metrics.length > 0 && (
          <dl className="space-y-2 text-sm">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere font-semibold tabular-nums"><bdi>{value}</bdi></dd>
              </div>
            ))}
          </dl>
        )}
        {!result && <p className="text-sm text-muted-foreground">{t('unreachable')}</p>}
      </section>
    )
  }

  return (
    <>
      <dl>
        <dt className="text-sm text-muted-foreground">{t('contribution')}</dt>
        <dd className="wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{money(report.contributionPerUnit)}</bdi></dd>
      </dl>
      <div className={report.profitTarget ? 'grid gap-3 sm:grid-cols-2' : undefined}>
        {milestone(t('threshold'), report.breakEven)}
        {report.profitTarget && milestone(t('goal'), report.profitTarget.milestone, report.profitTarget.targetProfit)}
      </div>
      <Output label={t('report')} filename="break-even.json" mimeType="application/json"
        fixedHeight textareaClassName="h-44 min-h-44" value={JSON.stringify(report, null, 2)} />
    </>
  )
}

export function BreakEvenCalculator() {
  const t = useTranslations('breakEven')
  const w = useTranslations('workbench')
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<Result>()
  const firstInput = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined

  function reset(next: BreakEvenInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateBreakEven(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      const field = event.currentTarget.elements.namedItem(`${id}-${calculation.field}`)
      if (field instanceof HTMLInputElement) field.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('amountHint')}</p>
            {breakEvenFields.map(field => {
              const inputId = `${id}-${field}`
              const fieldError = error?.field === field ? t(`errors.${error.error}`) : undefined
              return (
                <Field key={field} label={t(field)} htmlFor={inputId}>
                  <Input id={inputId} ref={field === 'fixedCosts' ? firstInput : undefined} dir="ltr"
                    inputMode="decimal" autoComplete="off" value={inputs[field]}
                    aria-required={field !== 'targetProfit'} aria-invalid={Boolean(fieldError)}
                    aria-describedby={fieldError ? `${id}-error ${id}-hint` : `${id}-hint`}
                    onChange={event => {
                      const value = event.target.value
                      setInputs(current => ({ ...current, [field]: value }))
                      setResult(undefined)
                    }} />
                  {fieldError && <div id={`${id}-error`}><ErrorMessage>{fieldError}</ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(breakEvenExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('empty')}</p>
          {report && <ResultDetails report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
