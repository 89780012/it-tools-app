import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  csvProfileExample, csvProfileRowLimit, csvProfileTextLimit, profileCsv, type CsvProfileDelimiter,
} from '@/lib/csv-column-profiler'
import { tableColumnLimit } from '@/lib/table-data'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'csv-column-profiler'
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'
type Inspection = ReturnType<typeof profileCsv>
type Report = Extract<Inspection, { ok: true }>['report']

function truncate(value: string, limit: number) {
  return value.length <= limit ? value : `${value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '')}…`
}

function CsvProfileResult({ report, format }: { report: Report; format: Intl.NumberFormat }) {
  const t = useTranslations('csvProfile')
  const [columnIndex, setColumnIndex] = useState(0)
  const column = report.columns[columnIndex]
  const json = useMemo(() => JSON.stringify(report, null, 2), [report])

  return (
    <>
      <Field label={t('column')} htmlFor="csv-profile-column">
        <select id="csv-profile-column" value={columnIndex} className={selectClass}
          onChange={event => setColumnIndex(Number(event.target.value))}>
          {report.columns.map(({ name }, index) => (
            <option key={index} value={index} dir="auto">{format.format(index + 1)} · {truncate(name, 100)}</option>
          ))}
        </select>
      </Field>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {(['filled', 'blank', 'distinct', 'repeats'] as const).map(stat => (
          <div key={stat} className="min-w-0 rounded-md border bg-muted/30 p-2 sm:p-3">
            <dt className="wrap-anywhere text-muted-foreground">{t(stat)}</dt>
            <dd className="text-lg font-semibold tabular-nums">{format.format(column[stat])}</dd>
          </div>
        ))}
      </dl>
      {column.topValues.length ? (
        <div className="overflow-hidden rounded-md border">
          <table className="w-full table-fixed text-start text-sm">
            <caption className="p-2 text-start font-medium">{t('topValues')}</caption>
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className="p-2 text-start">{t('value')}</th>
                <th scope="col" className="w-1/3 wrap-anywhere p-2 text-end">{t('count')}</th>
              </tr>
            </thead>
            <tbody>
              {column.topValues.map(({ value, count }) => (
                <tr key={value} className="border-t align-top">
                  <td className="p-2"><code dir="ltr" className="block wrap-anywhere text-xs">{truncate(JSON.stringify(value), 180)}</code></td>
                  <td className="p-2 text-end tabular-nums">{format.format(count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-muted-foreground">{t('noValues')}</p>}
      <Output label={t('report')} filename="csv-column-profile.json" mimeType="application/json" value={json} fixedHeight />
    </>
  )
}

export function CsvColumnProfiler() {
  const t = useTranslations('csvProfile')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale())
  const limits = { chars: format.format(csvProfileTextLimit), rows: format.format(csvProfileRowLimit), columns: format.format(tableColumnLimit) }
  const [source, setSource] = useState('')
  const [delimiter, setDelimiter] = useState<CsvProfileDelimiter>(',')
  const [result, setResult] = useState<Inspection>()
  const input = useRef<HTMLTextAreaElement>(null)
  const error = result?.ok === false ? t(`errors.${result.error}`, limits) : undefined
  const report = result?.ok ? result.report : undefined

  function setText(text: string) {
    setSource(text)
    setResult(undefined)
  }

  function fill(text: string) {
    setText(text)
    setDelimiter(',')
    input.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const inspection = profileCsv(source, delimiter)
    setResult(inspection)
    if (!inspection.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor="csv-profile-source">
              <Textarea ref={input} id="csv-profile-source" dir="ltr" spellCheck={false} autoComplete="off" value={source}
                className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error}
                aria-describedby={error ? 'csv-profile-hint csv-profile-error' : 'csv-profile-hint'}
                onChange={event => setText(event.target.value)} />
              <p id="csv-profile-hint" className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            <Field label={t('delimiter')} htmlFor="csv-profile-delimiter">
              <select id="csv-profile-delimiter" value={delimiter} className={selectClass} onChange={event => {
                setDelimiter(event.target.value as CsvProfileDelimiter)
                setResult(undefined)
              }}>
                <option value=",">{t('comma')}</option>
                <option value=";">{t('semicolon')}</option>
                <option value={'\t'}>{t('tab')}</option>
              </select>
            </Field>
            {error && <div id="csv-profile-error"><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('analyze')}</Button>
              <Button type="button" variant="outline" onClick={() => fill(csvProfileExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => fill('')}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm font-medium">
            {report ? t('summary', { rows: format.format(report.rowCount), columns: format.format(report.columns.length) }) : t('emptyResult')}
          </p>
          {report && <CsvProfileResult report={report} format={format} />}
        </Panel>
      </div>
    </Workbench>
  )
}
