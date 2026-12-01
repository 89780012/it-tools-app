import { useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { buildCsvPivot, CsvPivotError, exportCsvPivot, readPivotCsv, type PivotDelimiter, type PivotMethod, type PivotTable } from '@/lib/csv-pivot-table'
import { downloadText, ErrorMessage, Field, Panel, Workbench } from './workbench'

const example = 'Region,Quarter,Sales\nEast,Q1,125\nWest,Q1,90\nEast,Q2,155\nEast,Q1,25\nWest,Q2,110\nNorth,Q2,0'
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive'

export function CsvPivotTable() {
  const t = useTranslations('csvPivotTable')
  const w = useTranslations('workbench')
  const [source, setSource] = useState('')
  const [delimiter, setDelimiter] = useState<PivotDelimiter>(',')
  const [table, setTable] = useState<ReturnType<typeof readPivotCsv>>()
  const [rowField, setRowField] = useState(0)
  const [columnField, setColumnField] = useState(1)
  const [method, setMethod] = useState<PivotMethod>('count')
  const [valueField, setValueField] = useState(0)
  const [result, setResult] = useState<PivotTable>()
  const [error, setError] = useState<CsvPivotError>()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const rowRef = useRef<HTMLSelectElement>(null)
  const valueRef = useRef<HTMLSelectElement>(null)
  const sourceError = !!error && !table
  const fieldError = error?.code === 'fields'
  const valueError = error?.code === 'number' || error?.code === 'overflow'

  function resetResult() {
    setResult(undefined)
    setError(undefined)
  }

  function updateInput(nextSource: string, nextDelimiter: PivotDelimiter) {
    setSource(nextSource)
    setDelimiter(nextDelimiter)
    setTable(undefined)
    resetResult()
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    resetResult()
    try {
      const parsed = readPivotCsv(source, delimiter)
      setRowField(0)
      setColumnField(1)
      setMethod('count')
      setValueField(Math.min(2, parsed.columns.length - 1))
      setTable(parsed)
    } catch (caught) {
      if (!(caught instanceof CsvPivotError)) throw caught
      setTable(undefined)
      setError(caught)
      sourceRef.current?.focus()
    }
  }

  function summarize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!table) return
    resetResult()
    try {
      setResult(buildCsvPivot(table, rowField, columnField, method, valueField))
    } catch (caught) {
      if (!(caught instanceof CsvPivotError)) throw caught
      setError(caught)
      if (caught.code === 'fields' || caught.code === 'groups') rowRef.current?.focus()
      if (caught.code === 'number' || caught.code === 'overflow') valueRef.current?.focus()
    }
  }

  const options = table?.columns.map((name, index) => <option key={index} value={index} dir="auto">{name}</option>)
  const errorText = error && t(`errors.${error.code}`, { record: error.record })
  const displayLabel = (label: string) => label === '' ? t('blank') : label

  return (
    <Workbench toolId="csv-pivot-table">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={load}>
          <Field label={t('source')} htmlFor="pivot-source">
            <Textarea id="pivot-source" ref={sourceRef} value={source} dir="ltr" spellCheck={false}
              className="h-36 field-sizing-fixed font-mono" aria-invalid={sourceError}
              aria-describedby={sourceError ? 'pivot-source-hint pivot-source-error' : 'pivot-source-hint'}
              onChange={event => updateInput(event.target.value, delimiter)} />
            <p id="pivot-source-hint" className="text-sm text-muted-foreground">{t('sourceHint')}</p>
            {sourceError && <div id="pivot-source-error"><ErrorMessage>{errorText}</ErrorMessage></div>}
          </Field>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('delimiter')} htmlFor="pivot-delimiter">
              <select id="pivot-delimiter" className={selectClass} value={delimiter}
                onChange={event => updateInput(source, event.target.value as PivotDelimiter)}>
                <option value=",">{t('comma')}</option>
                <option value=";">{t('semicolon')}</option>
                <option value={'\t'}>{t('tab')}</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('load')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                updateInput(example, ',')
                sourceRef.current?.focus()
              }}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => {
                updateInput('', ',')
                sourceRef.current?.focus()
              }}>{w('clear')}</Button>
            </div>
          </div>
        </form>
        {table && <form className="space-y-4 border-t pt-4" onSubmit={summarize}>
          <p role="status" className="text-sm text-muted-foreground">{t('loaded', { rows: table.rows.length, columns: table.columns.length })}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label={t('row')} htmlFor="pivot-row">
              <select id="pivot-row" ref={rowRef} className={selectClass} value={rowField} aria-invalid={fieldError}
                aria-describedby={fieldError || error?.code === 'groups' ? 'pivot-options-error' : undefined}
                onChange={event => { setRowField(Number(event.target.value)); resetResult() }}>{options}</select>
            </Field>
            <Field label={t('column')} htmlFor="pivot-column">
              <select id="pivot-column" className={selectClass} value={columnField} aria-invalid={fieldError}
                aria-describedby={fieldError || error?.code === 'groups' ? 'pivot-options-error' : undefined}
                onChange={event => { setColumnField(Number(event.target.value)); resetResult() }}>{options}</select>
            </Field>
            <Field label={t('method')} htmlFor="pivot-method">
              <select id="pivot-method" className={selectClass} value={method}
                onChange={event => { setMethod(event.target.value as PivotMethod); resetResult() }}>
                <option value="count">{t('count')}</option>
                <option value="sum">{t('sum')}</option>
              </select>
            </Field>
            {method === 'sum' && <Field label={t('value')} htmlFor="pivot-value">
              <select id="pivot-value" ref={valueRef} className={selectClass} value={valueField} aria-invalid={valueError}
                aria-describedby={valueError ? 'pivot-options-error' : undefined}
                onChange={event => { setValueField(Number(event.target.value)); resetResult() }}>{options}</select>
            </Field>}
          </div>
          {error && <div id="pivot-options-error"><ErrorMessage>{errorText}</ErrorMessage></div>}
          <Button type="submit">{t('run')}</Button>
        </form>}
      </Panel>
      <Panel title={w('result')}>
        {table && result ? <>
          <p role="status" className="text-sm text-muted-foreground">{t('ready', { rows: result.rows.length, columns: result.columns.length })}</p>
          <div role="region" aria-label={t('result')} tabIndex={0} className="max-h-96 overflow-auto rounded-md border focus-visible:ring-2 focus-visible:ring-ring">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">{t('result')} <bdi>{table.columns[rowField]}</bdi> × <bdi>{table.columns[columnField]}</bdi></caption>
              <thead className="sticky top-0 bg-muted">
                <tr>
                  {[table.columns[rowField], ...result.columns, t('total')].map((label, index) =>
                    <th key={index} scope="col" className="border-b px-3 py-2 text-start">
                      <bdi className="block max-w-40 truncate" title={displayLabel(label)}>{displayLabel(label)}</bdi>
                    </th>)}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((label, index) => <tr key={label}>
                  <th scope="row" className="border-b px-3 py-2 text-start font-medium">
                    <bdi className="block max-w-40 truncate" title={displayLabel(label)}>{displayLabel(label)}</bdi>
                  </th>
                  {result.cells[index].map((cell, cellIndex) => <td key={cellIndex} className="border-b px-3 py-2 text-end tabular-nums"><bdi>{cell}</bdi></td>)}
                  <td className="border-b bg-muted/50 px-3 py-2 text-end font-medium tabular-nums"><bdi>{result.rowTotals[index]}</bdi></td>
                </tr>)}
              </tbody>
              <tfoot className="bg-muted/50 font-semibold">
                <tr>
                  <th scope="row" className="px-3 py-2 text-start">{t('total')}</th>
                  {[...result.columnTotals, result.total].map((total, index) => <td key={index} className="px-3 py-2 text-end tabular-nums"><bdi>{total}</bdi></td>)}
                </tr>
              </tfoot>
            </table>
          </div>
          <Button type="button" variant="outline" onClick={() => downloadText(
            exportCsvPivot(result, table.columns[rowField], t('total')), 'pivot-table.csv', 'text/csv;charset=utf-8',
          )}><Download />{t('download')}</Button>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </Workbench>
  )
}
