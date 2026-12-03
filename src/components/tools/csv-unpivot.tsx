import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ErrorMessage, Field, Panel, Workbench, downloadText } from './workbench'
import { CsvUnpivotError, readWideCsv, unpivotCsv, type CsvUnpivotDelimiter, type CsvUnpivotErrorCode } from '@/lib/csv-unpivot'

const example = 'sku,2026-01,2026-02\n001,12,9\n002,7,\n003,0,15'
const defaultNames: [string, string] = ['attribute', 'value']
type ToolError = { code: CsvUnpivotErrorCode; field: 'source' | 'selection' | 'names' | 'convert' }

export function CsvUnpivot() {
  const t = useTranslations('csvUnpivot')
  const common = useTranslations('workbench')
  const [source, setSource] = useState('')
  const [delimiter, setDelimiter] = useState<CsvUnpivotDelimiter>(',')
  const [table, setTable] = useState<ReturnType<typeof readWideCsv>>()
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [names, setNames] = useState(defaultNames)
  const [result, setResult] = useState<ReturnType<typeof unpivotCsv>>()
  const [error, setError] = useState<ToolError>()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const firstCheckboxRef = useRef<HTMLInputElement>(null)
  const attributeRef = useRef<HTMLInputElement>(null)
  const convertRef = useRef<HTMLButtonElement>(null)

  function clearResult() {
    setResult(undefined)
    setError(undefined)
  }

  function clearColumns() {
    clearResult()
    setTable(undefined)
    setSelected(new Set())
  }

  function readColumns() {
    clearColumns()
    try {
      setTable(readWideCsv(source, delimiter))
    } catch (caught) {
      const code = caught instanceof CsvUnpivotError ? caught.code : 'invalid'
      setError({ code, field: 'source' })
      sourceRef.current?.focus()
    }
  }

  function fill(nextSource: string) {
    clearColumns()
    setSource(nextSource)
    setDelimiter(',')
    setNames(defaultNames)
    if (nextSource) {
      setTable(readWideCsv(nextSource, ','))
      setSelected(new Set([1, 2]))
    }
    sourceRef.current?.focus()
  }

  function toggleColumn(index: number) {
    clearResult()
    const next = new Set(selected)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setSelected(next)
  }

  function convert(event: FormEvent) {
    event.preventDefault()
    if (!table) return
    clearResult()
    try {
      setResult(unpivotCsv(table, selected, names, delimiter))
    } catch (caught) {
      const code = caught instanceof CsvUnpivotError ? caught.code : 'invalid'
      if (code === 'selection') {
        setError({ code, field: 'selection' })
        firstCheckboxRef.current?.focus()
      } else if (code === 'names') {
        setError({ code, field: 'names' })
        attributeRef.current?.focus()
      } else {
        setError({ code, field: 'convert' })
        convertRef.current?.focus()
      }
    }
  }

  return (
    <Workbench toolId="csv-unpivot">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t('input')}>
          <form className="space-y-4" onSubmit={convert}>
            <Field label={t('source')} htmlFor="unpivot-source">
              <Textarea id="unpivot-source" ref={sourceRef} dir="ltr" wrap="off" value={source}
                className="h-36 field-sizing-fixed font-mono"
                aria-invalid={error?.field === 'source' || undefined}
                aria-describedby={error?.field === 'source' ? 'unpivot-hint unpivot-error' : 'unpivot-hint'}
                onChange={event => { setSource(event.target.value); clearColumns() }} />
              <p id="unpivot-hint" className="text-xs text-muted-foreground">{t('hint')}</p>
            </Field>
            <Field label={t('delimiter')} htmlFor="unpivot-delimiter">
              <select id="unpivot-delimiter" value={delimiter}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                onChange={event => { setDelimiter(event.target.value as CsvUnpivotDelimiter); clearColumns() }}>
                <option value=",">{t('comma')}</option>
                <option value=";">{t('semicolon')}</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={readColumns}>{t('read')}</Button>
              <Button type="button" variant="outline" onClick={() => fill(example)}>{common('example')}</Button>
              <Button type="button" variant="outline" onClick={() => fill('')}>{common('clear')}</Button>
            </div>
            <p role="status" className="text-sm text-muted-foreground empty:hidden">
              {table ? t('loaded', { columns: table.columns.length, rows: table.rows.length }) : ''}
            </p>
            {table && <>
              <fieldset className="min-w-0 space-y-2" aria-describedby={error?.field === 'selection' ? 'unpivot-selection-hint unpivot-error' : 'unpivot-selection-hint'}>
                <legend className="text-sm font-medium">{t('select')}</legend>
                <p id="unpivot-selection-hint" className="text-xs text-muted-foreground">{t('selectHint')}</p>
                <div className="grid max-h-48 gap-1 overflow-y-auto overscroll-contain rounded-md border p-2 sm:grid-cols-2">
                  {table.columns.map((name, index) => (
                    <label key={index} className="flex min-h-9 min-w-0 items-center gap-2 rounded-sm px-2 py-1 text-sm hover:bg-muted">
                      <input type="checkbox" ref={index === 0 ? firstCheckboxRef : undefined}
                        className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring"
                        checked={selected.has(index)} onChange={() => toggleColumn(index)}
                        aria-invalid={(index === 0 && error?.field === 'selection') || undefined}
                        aria-describedby={index === 0 && error?.field === 'selection' ? 'unpivot-error' : undefined} />
                      <bdi className="min-w-0 break-all whitespace-pre-wrap">{name}</bdi>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('attribute')} htmlFor="unpivot-attribute">
                  <Input id="unpivot-attribute" ref={attributeRef} dir="auto" value={names[0]}
                    aria-invalid={error?.field === 'names' || undefined}
                    aria-describedby={error?.field === 'names' ? 'unpivot-error' : undefined}
                    onChange={event => { setNames([event.target.value, names[1]]); clearResult() }} />
                </Field>
                <Field label={t('value')} htmlFor="unpivot-value">
                  <Input id="unpivot-value" dir="auto" value={names[1]}
                    aria-invalid={error?.field === 'names' || undefined}
                    aria-describedby={error?.field === 'names' ? 'unpivot-error' : undefined}
                    onChange={event => { setNames([names[0], event.target.value]); clearResult() }} />
                </Field>
              </div>
              <Button type="submit" ref={convertRef}
                aria-describedby={error?.field === 'convert' ? 'unpivot-error' : undefined}>{t('convert')}</Button>
            </>}
            {error && <div id="unpivot-error"><ErrorMessage>{t(`errors.${error.code}`)}</ErrorMessage></div>}
          </form>
        </Panel>
        <Panel title={t('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {result ? t('summary', { rows: result.rowCount }) : t('pending')}
          </p>
          {result && <>
            <Field label={t('preview')} htmlFor="unpivot-preview">
              <Textarea id="unpivot-preview" dir="ltr" wrap="off" readOnly value={result.preview}
                className="h-64 field-sizing-fixed font-mono"
                aria-describedby={result.preview !== result.text ? 'unpivot-preview-limit' : undefined} />
              {result.preview !== result.text && <p id="unpivot-preview-limit" className="text-xs text-muted-foreground">{t('previewLimit')}</p>}
            </Field>
            <Button type="button" variant="outline" onClick={() => downloadText(result.text, 'unpivoted.csv', 'text/csv;charset=utf-8')}>
              {t('download')}
            </Button>
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
