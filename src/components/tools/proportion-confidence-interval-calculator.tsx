import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateProportionInterval, confidenceLevels, countFields, maxTrials, type ProportionInputs } from '@/lib/proportion-confidence-interval'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'proportion-confidence-interval-calculator'
const defaults: ProportionInputs = { successes: '', trials: '', confidence: 95 }
const example: ProportionInputs = { ...defaults, successes: '42', trials: '100' }

export default function ProportionConfidenceIntervalCalculator() {
  const t = useTranslations('proportionInterval')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(defaults)
  const [result, setResult] = useState<ReturnType<typeof calculateProportionInterval>>()
  const firstInput = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const limit = new Intl.NumberFormat(locale).format(maxTrials)
  const percentages = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 4 })
  const nearBoundary = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 9 })
  const formatProportion = (value: number) =>
    (value < 0.0001 || value > 0.9999 ? nearBoundary : percentages).format(value)

  function edit(next: Partial<ProportionInputs>) {
    setInputs(current => ({ ...current, ...next }))
    setResult(undefined)
  }

  function reset(next: ProportionInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateProportionInterval(inputs)
    setResult(next)
    if (!next.ok) {
      const control = event.currentTarget.elements.namedItem(next.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form noValidate onSubmit={calculate} className="space-y-4">
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint', { limit })}</p>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {countFields.map(field => {
                const inputId = `${id}-${field}`
                const issue = error?.field === field ? error.error : undefined
                return (
                  <Field key={field} label={t(field)} htmlFor={inputId}>
                    <Input id={inputId} name={field} ref={field === 'successes' ? firstInput : undefined}
                      dir="ltr" inputMode="numeric" autoComplete="off" required value={inputs[field]}
                      aria-invalid={issue ? true : undefined}
                      aria-describedby={`${id}-hint${issue ? ` ${inputId}-error` : ''}`}
                      onChange={event => edit({ [field]: event.currentTarget.value })} />
                    {issue && <div id={`${inputId}-error`}><ErrorMessage>{t(`errors.${issue}`, { limit })}</ErrorMessage></div>}
                  </Field>
                )
              })}
            </div>
            <Field label={t('confidence')} htmlFor={`${id}-confidence`}>
              <select id={`${id}-confidence`} value={inputs.confidence}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                onChange={event => {
                  const confidence = confidenceLevels.find(level => level === Number(event.currentTarget.value))
                  if (confidence !== undefined) edit({ confidence })
                }}>
                {confidenceLevels.map(level => <option key={level} value={level}>{percentages.format(level / 100)}</option>)}
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(defaults)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground max-sm:rtl:pr-10">
            {report ? t('summary', { confidence: percentages.format(report.confidenceLevelPercent / 100) }) : t('waiting')}
          </p>
          {report && (
            <>
              <dl className="grid grid-cols-2 gap-2">
                <div className="col-span-2 rounded-md border bg-muted/40 p-3">
                  <dt className="text-sm text-muted-foreground">{t('observed')}</dt>
                  <dd className="mt-1 wrap-anywhere text-xl font-semibold tabular-nums"><bdi>{formatProportion(report.proportion)}</bdi></dd>
                </div>
                {(['lowerBound', 'upperBound'] as const).map(bound => (
                  <div key={bound} className="min-w-0 rounded-md border p-3">
                    <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(bound)}</dt>
                    <dd className="mt-1 wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{formatProportion(report[bound])}</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output label={t('report')} value={JSON.stringify(report, null, 2)} filename="proportion-confidence-interval.json"
                mimeType="application/json" fixedHeight textareaClassName="h-48 min-h-48" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
