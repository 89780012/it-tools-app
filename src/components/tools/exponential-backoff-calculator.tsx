import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  backoffExample, backoffJitterModes, calculateBackoff, type BackoffInputs,
} from '@/lib/exponential-backoff-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'exponential-backoff-calculator'
const emptyInputs: BackoffInputs = { initialDelay: '', multiplier: '', maxDelay: '', retryCount: '', jitter: 'none' }
const numericFields = ['initialDelay', 'multiplier', 'maxDelay', 'retryCount'] as const
const stats = ['minimumWaitMs', 'expectedWaitMs', 'maximumWaitMs'] as const
type Calculation = ReturnType<typeof calculateBackoff>
type Report = Extract<Calculation, { ok: true }>['report']

function BackoffResults({ report }: { report: Report }) {
  const t = useTranslations('backoffCalculator')
  const format = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 1 })

  return (
    <>
      <dl className="grid gap-2 sm:grid-cols-3">
        {stats.map(stat => (
          <div key={stat} className="flex min-w-0 items-baseline justify-between gap-2 rounded-md border bg-muted/30 p-3 sm:flex-col sm:items-stretch">
            <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(stat)}</dt>
            <dd className="shrink-0 wrap-anywhere font-semibold tabular-nums sm:text-lg"><bdi>{format.format(report[stat])}</bdi></dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2">
        <h2 id={`${id}-schedule`} className="text-sm font-medium">{t('schedule')}</h2>
        <p id={`${id}-schedule-hint`} className="text-xs leading-relaxed text-muted-foreground">{t('scheduleHint')}</p>
        <div role="region" aria-labelledby={`${id}-schedule`} aria-describedby={`${id}-schedule-hint`} tabIndex={0}
          className="max-h-72 overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <table className="w-full min-w-64 table-fixed text-xs tabular-nums sm:text-sm [&_:is(th,td)]:px-1.5 [&_:is(th,td)]:py-2 sm:[&_:is(th,td)]:px-2">
            <caption className="sr-only">{t('schedule')}</caption>
            <thead className="sticky top-0 z-10 bg-muted">
              <tr className="text-xs">
                <th scope="col" className="w-[16%] wrap-anywhere text-start">{t('retry')}</th>
                <th scope="col" className="w-[24%] wrap-anywhere text-end">{t('nominal')}</th>
                <th scope="col" className="w-[32%] wrap-anywhere text-end">{t('range')}</th>
                <th scope="col" className="w-[28%] wrap-anywhere text-end">{t('cumulative')}</th>
              </tr>
            </thead>
            <tbody>
              {report.schedule.map(row => (
                <tr key={row.retry} className="border-t odd:bg-muted/20">
                  <th scope="row" className="text-start font-medium">{format.format(row.retry)}</th>
                  <td className="wrap-anywhere text-end"><bdi>{format.format(row.nominalDelayMs)}</bdi></td>
                  <td className="wrap-anywhere text-end"><bdi dir="ltr">
                    {row.minimumDelayMs === row.maximumDelayMs
                      ? format.format(row.maximumDelayMs)
                      : `${format.format(row.minimumDelayMs)}–${format.format(row.maximumDelayMs)}`}
                  </bdi></td>
                  <td className="wrap-anywhere text-end"><bdi>{format.format(row.cumulativeMaxMs)}</bdi></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Output label={t('report')} value={JSON.stringify(report, null, 2)}
        filename="exponential-backoff.json" mimeType="application/json"
        fixedHeight textareaClassName="h-40 min-h-40" />
    </>
  )
}

export function ExponentialBackoffCalculator() {
  const t = useTranslations('backoffCalculator')
  const w = useTranslations('workbench')
  const [inputs, setInputs] = useState(emptyInputs)
  const [calculation, setCalculation] = useState<Calculation>()
  const firstInput = useRef<HTMLInputElement>(null)
  const failedField = calculation?.ok === false ? calculation.field : undefined
  const report = calculation?.ok ? calculation.report : undefined

  function edit(next: Partial<BackoffInputs>) {
    setInputs(current => ({ ...current, ...next }))
    setCalculation(undefined)
  }

  function reset(next: BackoffInputs) {
    setInputs(next)
    setCalculation(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = calculateBackoff(inputs)
    setCalculation(result)
    if (!result.ok) {
      const field = event.currentTarget.elements.namedItem(result.field)
      if (field instanceof HTMLInputElement) field.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {numericFields.map(field => {
                const fieldId = `${id}-${field}`
                const invalid = failedField === field
                return (
                  <Field key={field} htmlFor={fieldId} label={t(field)}>
                    <Input id={fieldId} name={field} value={inputs[field]} dir="ltr" autoComplete="off"
                      ref={field === 'initialDelay' ? firstInput : undefined}
                      inputMode={field === 'multiplier' ? 'decimal' : 'numeric'} aria-required="true"
                      aria-invalid={invalid} aria-describedby={invalid ? `${fieldId}-error` : undefined}
                      onChange={event => edit({ [field]: event.target.value })} />
                    {invalid && <div id={`${fieldId}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                  </Field>
                )
              })}
            </div>
            <Field htmlFor={`${id}-jitter`} label={t('jitter')}>
              <select id={`${id}-jitter`} value={inputs.jitter}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring"
                onChange={event => edit({ jitter: event.target.value as BackoffInputs['jitter'] })}>
                {backoffJitterModes.map(mode => <option key={mode} value={mode}>{t(`modes.${mode}`)}</option>)}
              </select>
              <p className="text-xs leading-relaxed text-muted-foreground">{t('waitHint')}</p>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(backoffExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{t(report ? 'ready' : 'empty')}</p>
          {report && <BackoffResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
