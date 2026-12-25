import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateTimesheet, decimalHours, timesheetExample, timesheetLimits } from '@/lib/timesheet-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'timesheet-calculator'
const sourceId = `${id}-source`
const panelClass = 'max-sm:gap-3 max-sm:py-4 max-sm:*:px-2'

export default function TimesheetCalculator() {
  const t = useTranslations('timesheet')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof calculateTimesheet>>()
  const issue = result?.ok === false ? result.issue : undefined
  const report = result?.ok ? result : undefined
  const number = new Intl.NumberFormat(locale)
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const hours = new Intl.NumberFormat(locale, { style: 'unit', unit: 'hour', unitDisplay: 'short' })
  const minutes = new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'short' })
  const duration = (total: number) => `${hours.format(Math.floor(total / 60))} ${minutes.format(total % 60)}`

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    input.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateTimesheet(source)
    setResult(next)
    if (!next.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')} className={panelClass}>
          <form className="space-y-4" onSubmit={calculate} noValidate>
            <Field label={t('source')} htmlFor={sourceId}>
              <p id={`${sourceId}-hint`} className="space-y-1 text-sm text-muted-foreground">
                <span className="block">{t('hint')}</span>
                <code dir="ltr" className="inline-block text-xs">2026-12-21,09:00,17:30,30</code>
              </p>
              <Textarea id={sourceId} ref={input} dir="ltr" value={source} required wrap="off"
                spellCheck={false} autoCapitalize="off" autoCorrect="off"
                className="h-24 field-sizing-fixed font-mono max-sm:px-1.5 md:h-36"
                aria-invalid={issue ? true : undefined}
                aria-describedby={`${sourceId}-hint${issue ? ` ${sourceId}-error` : ''}`}
                onChange={event => update(event.currentTarget.value)} />
              {issue && <div id={`${sourceId}-error`}>
                <ErrorMessage>{t(`errors.${issue.code}`, {
                  line: 'line' in issue ? number.format(issue.line) : '',
                  other: 'other' in issue ? number.format(issue.other) : '',
                  shifts: number.format(timesheetLimits.shifts),
                  units: number.format(timesheetLimits.units),
                })}</ErrorMessage>
              </div>}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(timesheetExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className={panelClass}>
          <div className="space-y-4 max-[360px]:rtl:pr-8">
            <div role="status">
              {report ? <dl>
                <dt className="text-sm text-muted-foreground">{t('total')}</dt>
                <dd className="mt-1 space-y-1">
                  <p className="text-2xl font-semibold tabular-nums" data-testid="net-work-time">
                    <bdi>{duration(report.netMinutes)}</bdi>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('decimalHours', { hours: decimal.format(decimalHours(report.netMinutes)) })}
                  </p>
                </dd>
              </dl> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
            </div>
            {report && <Output value={report.csv} label={t('export')} filename="timesheet.csv"
              mimeType="text/csv;charset=utf-8" showPreview={false} copyError={t('copyError')} />}
          </div>
          {report &&
            <table className="w-full text-start text-xs sm:text-sm">
              <caption className="mb-2 text-start text-sm font-medium">
                {t('shifts', { count: number.format(report.shifts.length) })}
              </caption>
              <thead className="border-y text-muted-foreground">
                <tr>
                  {(['start', 'end', 'breakMinutes', 'net'] as const).map(key => (
                    <th key={key} scope="col" className="wrap-anywhere px-1 py-2 text-start font-medium">
                      {t(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.shifts.map(shift => (
                  <tr key={shift.line}>
                    <td className="px-1 py-2"><bdi dir="ltr" className="whitespace-nowrap">{shift.startDate}<br />{shift.startTime}</bdi></td>
                    <td className="px-1 py-2"><bdi dir="ltr" className="whitespace-nowrap">{shift.endDate}<br />{shift.endTime}</bdi></td>
                    <td className="px-1 py-2 tabular-nums">{number.format(shift.breakMinutes)}</td>
                    <td className="px-1 py-2 tabular-nums"><bdi>{duration(shift.netMinutes)}</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        </Panel>
      </div>
    </Workbench>
  )
}
