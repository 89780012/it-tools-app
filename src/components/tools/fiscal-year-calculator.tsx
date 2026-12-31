import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { calculateFiscalYear, fiscalYearExample } from '@/lib/fiscal-year-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'fiscal-year-calculator'
const empty = { date: '', startMonth: 1 }

function DateRange({ start, end }: { start: string; end: string }) {
  return (
    <span dir="ltr" className="inline-flex flex-wrap items-center gap-x-1.5 font-mono tabular-nums max-sm:text-xs">
      <time dateTime={start}>{start}</time>–<time dateTime={end}>{end}</time>
    </span>
  )
}

export default function FiscalYearCalculator() {
  const t = useTranslations('fiscalYear')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const numbers = new Intl.NumberFormat(locale)
  const months = new Intl.DateTimeFormat(locale, { month: 'long', calendar: 'gregory', timeZone: 'UTC' })
  const dateRef = useRef<HTMLInputElement>(null)
  const monthRef = useRef<HTMLSelectElement>(null)
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof calculateFiscalYear>>()
  const report = result?.ok ? result.report : undefined
  const error = result?.ok === false ? result.error : undefined
  const dateError = error === 'invalidDate' || error === 'outsideRange'

  function reset(values: typeof empty) {
    setInput(values)
    setResult(undefined)
    dateRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateFiscalYear(input.date, input.startMonth)
    setResult(next)
    if (!next.ok) (next.error === 'invalidMonth' ? monthRef : dateRef).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      {/* The noticeboard cat is docked on the physical right in both directions. */}
      <div className="grid items-start gap-4 max-sm:pr-6 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('date')} htmlFor={`${id}-date`}>
              <Input id={`${id}-date`} ref={dateRef} type="text" value={input.date} required dir="ltr"
                autoComplete="off" spellCheck={false} className="scroll-mt-20 font-mono"
                aria-invalid={dateError || undefined}
                aria-describedby={`${id}-format${dateError ? ` ${id}-error` : ''}`}
                onChange={event => { setInput({ ...input, date: event.currentTarget.value }); setResult(undefined) }} />
              <p id={`${id}-format`} className="text-sm text-muted-foreground">{t('format')}</p>
            </Field>
            <Field label={t('startMonth')} htmlFor={`${id}-month`}>
              <select id={`${id}-month`} ref={monthRef} value={input.startMonth}
                className="block h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-base focus-visible:outline-2 focus-visible:outline-ring md:text-sm"
                aria-invalid={error === 'invalidMonth' || undefined}
                aria-describedby={error === 'invalidMonth' ? `${id}-error` : undefined}
                onChange={event => { setInput({ ...input, startMonth: Number(event.currentTarget.value) }); setResult(undefined) }}>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index} value={index + 1}>{months.format(new Date(Date.UTC(2000, index, 1)))}</option>
                ))}
              </select>
            </Field>
            {error && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${error}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:[&_button]:px-3">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(fiscalYearExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(empty)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm font-medium">
            {report ? t('summary', {
              quarter: numbers.format(report.fiscalQuarter), month: numbers.format(report.fiscalMonth),
            }) : t('waiting')}
          </p>
          {report && (
            <>
              <dl className="space-y-1 text-sm">
                <dt className="text-muted-foreground">{t('yearRange')}</dt>
                <dd><DateRange start={report.fiscalYearStart} end={report.fiscalYearEnd} /></dd>
              </dl>
              <ul aria-label={t('quarters')} className="space-y-1 text-sm">
                {report.quarters.map(({ quarter, start, end }) => (
                  <li key={quarter} aria-current={quarter === report.fiscalQuarter ? 'true' : undefined}
                    className="flex flex-wrap justify-between gap-x-3 rounded-md border px-2.5 py-1.5 aria-current:border-primary aria-current:bg-accent">
                    <span className="font-medium">{t('quarter', { number: numbers.format(quarter) })}</span>
                    <DateRange start={start} end={end} />
                  </li>
                ))}
              </ul>
              <Output value={JSON.stringify(report, null, 2)} label={t('report')} filename="fiscal-year.json"
                mimeType="application/json;charset=utf-8" textareaClassName="h-32 min-h-32 field-sizing-fixed" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
