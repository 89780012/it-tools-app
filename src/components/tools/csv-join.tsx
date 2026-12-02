import { useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { CsvJoinError, exportCsvJoin, joinCsvTables, readJoinTable, type JoinDelimiter, type JoinMode } from '@/lib/csv-join'
import { type DataTable } from '@/lib/table-data'
import { downloadText, ErrorMessage, Field, Panel, Workbench } from './workbench'

const leftExample = 'order_id,customer_id,amount\nO-101,C01,42\nO-102,C02,15\nO-103,C01,30\nO-104,C04,12'
const rightExample = 'id,customer,city\nC01,Ada,London\nC02,Lin,Taipei\nC03,Sofia,Lisbon'
const previewRows = 20
const previewColumns = 12
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring'

function preview(value: string) {
  return value.length > 120 ? `${value.slice(0, 120)}…` : value
}

export function CsvJoin() {
  const t = useTranslations('csvJoin')
  const w = useTranslations('workbench')
  const [leftSource, setLeftSource] = useState('')
  const [rightSource, setRightSource] = useState('')
  const [delimiter, setDelimiter] = useState<JoinDelimiter>(',')
  const [tables, setTables] = useState<{ left: DataTable; right: DataTable }>()
  const [leftKey, setLeftKey] = useState(0)
  const [rightKey, setRightKey] = useState(0)
  const [mode, setMode] = useState<JoinMode>('left')
  const [result, setResult] = useState<DataTable>()
  const [error, setError] = useState<{ code: CsvJoinError['code']; side?: 'left' | 'right' }>()
  const leftRef = useRef<HTMLTextAreaElement>(null)
  const rightRef = useRef<HTMLTextAreaElement>(null)

  function resetResult() {
    setResult(undefined)
    setError(undefined)
  }

  function invalidateTables() {
    setTables(undefined)
    resetResult()
  }

  function replaceSources(left: string, right: string) {
    setLeftSource(left)
    setRightSource(right)
    setDelimiter(',')
    setMode('left')
    invalidateTables()
    leftRef.current?.focus()
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    invalidateTables()
    let side: 'left' | 'right' = 'left'
    try {
      const left = readJoinTable(leftSource, delimiter)
      side = 'right'
      const right = readJoinTable(rightSource, delimiter)
      const sharedKey = left.columns.findIndex(name => right.columns.includes(name))
      setLeftKey(sharedKey < 0 ? 0 : sharedKey)
      setRightKey(sharedKey < 0 ? 0 : right.columns.indexOf(left.columns[sharedKey]))
      setTables({ left, right })
    } catch (caught) {
      if (!(caught instanceof CsvJoinError)) throw caught
      setError({ code: caught.code, side })
      const source = side === 'left' ? leftRef : rightRef
      source.current?.focus()
    }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!tables) return
    resetResult()
    try {
      setResult(joinCsvTables(tables.left, tables.right, leftKey, rightKey, mode))
    } catch (caught) {
      if (!(caught instanceof CsvJoinError)) throw caught
      setError({ code: caught.code })
    }
  }

  const inputs = [
    { side: 'left', value: leftSource, setValue: setLeftSource, ref: leftRef, key: leftKey, setKey: setLeftKey },
    { side: 'right', value: rightSource, setValue: setRightSource, ref: rightRef, key: rightKey, setKey: setRightKey },
  ] as const
  const leftWidth = tables?.left.columns.length ?? 0
  const rightWidth = tables?.right.columns.length ?? 0
  const leftPreviewWidth = Math.min(leftWidth, Math.max(previewColumns / 2, previewColumns - rightWidth))
  const rightPreviewWidth = Math.min(rightWidth, previewColumns - leftPreviewWidth)
  const visibleColumns = [
    ...Array.from({ length: leftPreviewWidth }, (_, index) => index),
    ...Array.from({ length: rightPreviewWidth }, (_, index) => leftWidth + index),
  ]

  return (
    <Workbench toolId="csv-join">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={load}>
          <p id="csv-join-input-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            {inputs.map(({ side, value, setValue, ref }) => (
              <Field key={side} label={t(`${side}Source`)} htmlFor={`csv-join-${side}-source`}>
                <Textarea id={`csv-join-${side}-source`} ref={ref} dir="ltr" spellCheck={false} value={value}
                  className="h-36 field-sizing-fixed font-mono" aria-invalid={error?.side === side}
                  aria-describedby={error?.side === side ? `csv-join-input-hint csv-join-${side}-error` : 'csv-join-input-hint'}
                  onChange={event => {
                    setValue(event.target.value)
                    invalidateTables()
                  }} />
                {error?.side === side && <div id={`csv-join-${side}-error`}><ErrorMessage>{t(`errors.${error.code}`)}</ErrorMessage></div>}
              </Field>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('delimiter')} htmlFor="csv-join-delimiter">
              <select id="csv-join-delimiter" className={selectClass} value={delimiter} onChange={event => {
                setDelimiter(event.target.value as JoinDelimiter)
                invalidateTables()
              }}>
                <option value=",">{t('comma')}</option>
                <option value=";">{t('semicolon')}</option>
                <option value={'\t'}>{t('tab')}</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('load')}</Button>
              <Button type="button" variant="outline" onClick={() => replaceSources(leftExample, rightExample)}>{w('example')}</Button>
              <Button type="button" variant="outline" onClick={() => replaceSources('', '')}>{w('clear')}</Button>
            </div>
          </div>
        </form>
        {tables && (
          <form className="space-y-4 border-t pt-4" onSubmit={join}>
            <div className="grid gap-3 sm:grid-cols-3">
              {inputs.map(({ side, key, setKey }) => (
                <Field key={side} label={t(`${side}Key`)} htmlFor={`csv-join-${side}-key`}>
                  <select id={`csv-join-${side}-key`} className={selectClass} value={key} onChange={event => {
                    setKey(Number(event.target.value))
                    resetResult()
                  }}>
                    {tables[side].columns.map((name, index) => <option key={index} value={index} dir="auto">{name}</option>)}
                  </select>
                </Field>
              ))}
              <Field label={t('mode')} htmlFor="csv-join-mode">
                <select id="csv-join-mode" className={selectClass} value={mode} onChange={event => {
                  setMode(event.target.value as JoinMode)
                  resetResult()
                }}>
                  <option value="inner">{t('inner')}</option>
                  <option value="left">{t('left')}</option>
                  <option value="full">{t('full')}</option>
                </select>
              </Field>
            </div>
            <Button type="submit">{t('join')}</Button>
            {error && !error.side && <ErrorMessage>{t(`errors.${error.code}`)}</ErrorMessage>}
          </form>
        )}
      </Panel>
      <Panel title={t('result')}>
        <p role="status" className="text-sm text-muted-foreground">{result
          ? t('summary', { rows: result.rows.length, columns: result.columns.length })
          : t('empty')}</p>
        {result && (
          <>
            <p className="text-sm text-muted-foreground">{t('previewHint')}</p>
            <div role="region" aria-label={t('result')} tabIndex={0} className="max-h-96 overflow-auto rounded-md border focus-visible:ring-2 focus-visible:ring-ring">
              <table className="w-full text-start text-sm">
                <thead className="sticky top-0 bg-muted">
                  <tr>{visibleColumns.map(column => (
                    <th key={column} scope="col" className="min-w-24 max-w-48 break-words px-3 py-2 text-start"><bdi>{preview(result.columns[column])}</bdi></th>
                  ))}</tr>
                </thead>
                <tbody>
                  {result.rows.slice(0, previewRows).map((row, index) => (
                    <tr key={index} className="border-t">
                      {visibleColumns.map(column => (
                        <td key={column} className="max-w-48 break-words px-3 py-2 whitespace-pre-wrap"><bdi>{preview(row[column])}</bdi></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button type="button" variant="outline" onClick={() => downloadText(exportCsvJoin(result), 'joined.csv', 'text/csv;charset=utf-8')}>
              <Download aria-hidden="true" />{t('download')}
            </Button>
          </>
        )}
      </Panel>
    </Workbench>
  )
}
