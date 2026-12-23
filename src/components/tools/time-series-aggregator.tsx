import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  aggregateTimeSeries, seriesColumns, timeSeriesBucketLimit, timeSeriesCsv, timeSeriesExample,
  timeSeriesSampleLimit, timeSeriesTextLimit, type TimeSeriesReport,
} from '@/lib/time-series-aggregator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'time-series-aggregator'
const sourceId = `${id}-source`
const intervalId = `${id}-interval`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const previewId = `${id}-preview`
const pageSize = 10
const defaults = { source: '', interval: '15', includeEmpty: false }

function SeriesResults({ report }: { report: TimeSeriesReport }) {
  const t = useTranslations('timeSeriesAggregator')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(0)
  const csv = useMemo(() => timeSeriesCsv(report), [report])
  const pages = Math.ceil(report.rows.length / pageSize)
  const rows = report.rows.slice(page * pageSize, (page + 1) * pageSize)

  return (
    <>
      <Output value={csv} filename="time-series.csv" mimeType="text/csv;charset=utf-8"
        label={t('export')} copyError={t('copyError')} showPreview={false} />
      <div className="space-y-2">
        <div role="region" aria-labelledby={previewId} tabIndex={0}
          className="overflow-x-auto rounded-md border focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <table className="w-full text-start text-sm">
            <caption id={previewId} className="px-3 py-2 text-start font-medium">{t('preview')}</caption>
            <thead className="border-y bg-muted/40 text-xs">
              <tr>
                {seriesColumns.map(column => (
                  <th key={column} scope="col" className="whitespace-nowrap px-3 py-2 text-start font-medium">
                    {t(`columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(row => (
                <tr key={row.start_utc}>
                  <th scope="row" className="whitespace-nowrap px-3 py-2 text-start font-mono font-medium">
                    <time dateTime={row.start_utc} dir="ltr" className="inline-block">{row.start_utc}</time>
                  </th>
                  {seriesColumns.slice(1).map(column => (
                    <td key={column} className="whitespace-nowrap px-3 py-2 tabular-nums"><bdi dir="ltr">{row[column]}</bdi></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {navigation('previous')}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
              {navigation('next')}
            </Button>
            <p role="status" className="text-sm text-muted-foreground">
              {t('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
            </p>
          </div>
        )}
      </div>
    </>
  )
}

export default function TimeSeriesAggregator() {
  const t = useTranslations('timeSeriesAggregator')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceField = useRef<HTMLTextAreaElement>(null)
  const intervalField = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState(defaults)
  const [result, setResult] = useState<ReturnType<typeof aggregateTimeSeries>>()
  const report = result?.ok ? result.report : undefined
  const failure = result?.ok === false ? result : undefined
  const error = failure && t(`errors.${failure.error}`, {
    characters: numbers.format(timeSeriesTextLimit), samples: numbers.format(timeSeriesSampleLimit),
    windows: numbers.format(timeSeriesBucketLimit),
    ...('record' in failure && { row: numbers.format(failure.record) }),
  })

  function update(values: Partial<typeof defaults>) {
    setInput(previous => ({ ...previous, ...values }))
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = aggregateTimeSeries(input.source, input.interval, input.includeEmpty)
    setResult(next)
    if (!next.ok) (next.field === 'source' ? sourceField : intervalField).current?.focus()
  }

  function reset(example: boolean) {
    const values = example ? { ...defaults, source: timeSeriesExample, includeEmpty: true } : defaults
    setInput(values)
    setResult(example ? aggregateTimeSeries(values.source, values.interval, values.includeEmpty) : undefined)
    sourceField.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <form onSubmit={submit} noValidate autoComplete="off" className="space-y-4">
          <Field label={t('source')} htmlFor={sourceId}>
            <p id={hintId} className="text-xs text-muted-foreground">{t('hint')}</p>
            <Textarea id={sourceId} ref={sourceField} value={input.source} onChange={event => update({ source: event.target.value })}
              aria-invalid={failure?.field === 'source'} aria-describedby={`${hintId}${failure?.field === 'source' ? ` ${errorId}` : ''}`}
              dir="ltr" wrap="off" spellCheck={false} className="h-40 field-sizing-fixed font-mono" />
          </Field>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <Field label={t('interval')} htmlFor={intervalId}>
              <Input id={intervalId} ref={intervalField} value={input.interval}
                onChange={event => update({ interval: event.target.value })} inputMode="numeric" dir="ltr"
                aria-invalid={failure?.field === 'interval'} aria-describedby={failure?.field === 'interval' ? errorId : undefined}
                className="max-w-32" />
            </Field>
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={input.includeEmpty}
                onChange={event => update({ includeEmpty: event.target.checked })}
                className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
              {t('includeEmpty')}
            </label>
          </div>
          {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('aggregate')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(true)}>{shared('example')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(false)}>{shared('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={shared('result')}>
        <p role="status" className="text-sm text-muted-foreground">
          {report ? t('summary', {
            samples: numbers.format(report.samples), windows: numbers.format(report.rows.length),
            empty: numbers.format(report.emptyBuckets),
          }) : t('empty')}
        </p>
        {report && <SeriesResults report={report} />}
      </Panel>
    </Workbench>
  )
}
