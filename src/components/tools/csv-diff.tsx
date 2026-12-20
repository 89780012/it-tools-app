import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  compareCsvSnapshots, csvDiffExample, csvDiffRowLimit, csvDiffTextLimit, readCsvSnapshots,
  type CsvDiffDelimiter, type CsvDiffReport, type SnapshotSide,
} from '@/lib/csv-diff'
import { tableColumnLimit } from '@/lib/table-data'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'csv-diff'
const sides = ['before', 'after'] as const
const kinds = ['changed', 'added', 'removed'] as const
const previewRows = 10
const previewCells = 4
const selectClass = 'block h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'
type SnapshotInput = ReturnType<typeof readCsvSnapshots>
type Comparison = ReturnType<typeof compareCsvSnapshots>

function shorten(value: string, limit = 140) {
  return value.length <= limit ? value : `${value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '')}…`
}

function DiffResult({ report, format }: { report: CsvDiffReport; format: Intl.NumberFormat }) {
  const t = useTranslations('csvDiff')
  const json = useMemo(() => {
    const compact = JSON.stringify(report)
    return compact.length <= 25_000 ? JSON.stringify(report, null, 2) : compact
  }, [report])
  const showJson = json.length <= 100_000
  const [kind, setKind] = useState<(typeof kinds)[number]>(
    () => kinds.find(type => report[type].length > 0) ?? 'changed',
  )
  const summary = useRef<HTMLDivElement>(null)
  useEffect(() => {
    summary.current?.focus()
  }, [report])
  const records = report[kind]
  const counts = {
    added: report.added.length, removed: report.removed.length,
    changed: report.changed.length, unchanged: report.unchanged,
  }

  return (
    <>
      <div ref={summary} role="status" tabIndex={-1} className="scroll-mt-16 rounded-md focus-visible:outline-2 focus-visible:outline-ring">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(['added', 'removed', 'changed', 'unchanged'] as const).map(stat => (
            <div key={stat} className="min-w-0 rounded-md border bg-muted/30 p-2 sm:p-3">
              <dt className="wrap-anywhere text-sm text-muted-foreground">{t(stat)}</dt>
              <dd className="text-lg font-semibold tabular-nums">{format.format(counts[stat])}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Field label={t('preview')} htmlFor="csv-diff-preview">
        <select id="csv-diff-preview" value={kind} className={`${selectClass} max-w-sm`}
          onChange={event => setKind(event.target.value as typeof kind)}>
          {kinds.map(type => <option key={type} value={type}>{t(type)}</option>)}
        </select>
      </Field>
      {records.length === 0 ? <p className="text-sm text-muted-foreground">{t('noRecords')}</p> : (
        <ul aria-label={t(kind)} className="divide-y rounded-md border">
          {records.slice(0, previewRows).map(record => (
            <li key={JSON.stringify(record.key)} className="space-y-2 p-3 text-sm">
              <code dir="ltr" className="block wrap-anywhere font-semibold">{shorten(JSON.stringify(record.key))}</code>
              {'cells' in record && (
                <>
                  <dl className="space-y-2">
                    {record.cells.slice(0, previewCells).map(cell => (
                      <div key={cell.columnIndex} className="grid gap-1 sm:grid-cols-3 sm:gap-3">
                        <dt className="wrap-anywhere font-medium"><bdi>{shorten(report.columns[cell.columnIndex])}</bdi></dt>
                        <dd className="min-w-0 wrap-anywhere"><span className="text-muted-foreground">{t('oldValue')} </span><code dir="ltr">{shorten(JSON.stringify(cell.before))}</code></dd>
                        <dd className="min-w-0 wrap-anywhere"><span className="text-muted-foreground">{t('newValue')} </span><code dir="ltr">{shorten(JSON.stringify(cell.after))}</code></dd>
                      </div>
                    ))}
                  </dl>
                  {record.cells.length > previewCells && (
                    <p className="text-xs text-muted-foreground">{t('moreCells', { count: format.format(record.cells.length - previewCells) })}</p>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {records.length > previewRows && (
        <p className="text-xs text-muted-foreground">{t('previewLimit', { shown: format.format(previewRows), total: format.format(records.length) })}</p>
      )}
      <Output label={t('report')} value={json} filename="csv-diff.json" mimeType="application/json"
        fixedHeight showPreview={showJson} copyError={showJson ? undefined : t('copyError')} />
    </>
  )
}

export function CsvDiff() {
  const t = useTranslations('csvDiff')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale())
  const limits = { chars: format.format(csvDiffTextLimit), rows: format.format(csvDiffRowLimit), columns: format.format(tableColumnLimit) }
  const [source, setSource] = useState({ before: '', after: '' })
  const [delimiter, setDelimiter] = useState<CsvDiffDelimiter>(',')
  const [loaded, setLoaded] = useState<SnapshotInput>()
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [comparison, setComparison] = useState<Comparison>()
  const beforeInput = useRef<HTMLTextAreaElement>(null)
  const afterInput = useRef<HTMLTextAreaElement>(null)
  const keyInputs = useRef<HTMLFieldSetElement>(null)
  const snapshots = loaded?.ok ? loaded.snapshots : undefined
  const inputError = loaded?.ok === false ? loaded : undefined
  const keyError = comparison && 'error' in comparison ? comparison : undefined
  const report = comparison && 'report' in comparison ? comparison.report : undefined

  useEffect(() => {
    if (snapshots) keyInputs.current?.focus()
  }, [snapshots])

  function resetResults() {
    setLoaded(undefined)
    setComparison(undefined)
  }

  function fill(values: Record<SnapshotSide, string>) {
    setSource(values)
    setDelimiter(',')
    resetResults()
    beforeInput.current?.focus()
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = readCsvSnapshots(source, delimiter)
    setLoaded(result)
    setComparison(undefined)
    if (result.ok) setSelected(new Set([0]))
    else (result.side === 'before' ? beforeInput : afterInput).current?.focus()
  }

  function toggleColumn(index: number, checked: boolean) {
    const next = new Set(selected)
    if (checked) next.add(index)
    else next.delete(index)
    setSelected(next)
    setComparison(undefined)
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!snapshots) return
    const result = compareCsvSnapshots(snapshots, selected)
    setComparison(result)
    if ('error' in result) keyInputs.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <Panel title={w('input')}>
        <form onSubmit={load} className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {sides.map(side => {
              const error = inputError?.side === side ? inputError.error : undefined
              return (
                <Field key={side} label={t(side)} htmlFor={`csv-diff-${side}`}>
                  <Textarea ref={side === 'before' ? beforeInput : afterInput} id={`csv-diff-${side}`} dir="ltr"
                    spellCheck={false} autoComplete="off" value={source[side]} className="h-40 field-sizing-fixed font-mono"
                    aria-invalid={!!error} aria-describedby={error ? 'csv-diff-limits csv-diff-input-error' : 'csv-diff-limits'}
                    onChange={event => {
                      setSource({ ...source, [side]: event.target.value })
                      resetResults()
                    }} />
                  {error && <div id="csv-diff-input-error"><ErrorMessage>{t(`errors.${error}`, limits)}</ErrorMessage></div>}
                </Field>
              )
            })}
          </div>
          <p id="csv-diff-limits" className="text-sm text-muted-foreground">{t('limits', limits)}</p>
          <Field label={t('delimiter')} htmlFor="csv-diff-delimiter">
            <select id="csv-diff-delimiter" value={delimiter} className={`${selectClass} max-w-sm`}
              onChange={event => {
                setDelimiter(event.target.value as CsvDiffDelimiter)
                resetResults()
              }}>
              <option value=",">{t('comma')}</option>
              <option value=";">{t('semicolon')}</option>
              <option value={'\t'}>{t('tab')}</option>
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('read')}</Button>
            <Button type="button" variant="outline" onClick={() => fill(csvDiffExample)}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => fill({ before: '', after: '' })}>{w('clear')}</Button>
          </div>
        </form>
        {snapshots && (
          <form onSubmit={compare} className="space-y-3 border-t pt-4">
            <fieldset ref={keyInputs} tabIndex={-1} className="min-w-0 space-y-2 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
              aria-describedby={keyError ? 'csv-diff-key-help csv-diff-key-error' : 'csv-diff-key-help'}>
              <legend className="text-sm font-medium">{t('keyColumns')}</legend>
              <p id="csv-diff-key-help" className="text-sm text-muted-foreground">{t('keyHelp')}</p>
              <div className="grid max-h-48 gap-x-2 overflow-y-auto rounded-md border p-1 sm:grid-cols-2 lg:grid-cols-3">
                {snapshots.columns.map((column, index) => (
                  <label key={column} className="flex min-w-0 cursor-pointer items-start gap-2 rounded px-2 py-2 text-sm hover:bg-muted">
                    <input type="checkbox" checked={selected.has(index)} onChange={event => toggleColumn(index, event.target.checked)}
                      className="mt-0.5 size-4 shrink-0 accent-primary" />
                    <bdi className="wrap-anywhere">{column}</bdi>
                  </label>
                ))}
              </div>
            </fieldset>
            {keyError && (
              <div id="csv-diff-key-error"><ErrorMessage>{t(`errors.${keyError.error}`, 'side' in keyError ? {
                snapshot: t(keyError.side), row: format.format(keyError.row),
                first: keyError.error === 'duplicateKey' ? format.format(keyError.first) : '',
              } : undefined)}</ErrorMessage></div>
            )}
            <Button type="submit">{t('compare')}</Button>
          </form>
        )}
      </Panel>
      <Panel title={w('result')}>
        {report ? <DiffResult report={report} format={format} /> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
      </Panel>
    </Workbench>
  )
}
