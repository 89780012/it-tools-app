import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ErrorMessage, Field, Panel, Workbench, downloadBlob, downloadText } from './workbench'
import { CsvSplitError, csvFileByteLimit, splitCsv, type CsvSplitDelimiter, type CsvSplitErrorCode } from '@/lib/csv-splitter'

const initialBatchSize = '1000'
const example = 'id,item,notes\n001,Notebook,"blue, lined"\n002,Pen,black\n003,Labels,"fragile\nkeep dry"\n004,Tape,clear\n005,Box,large'
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50'
type ToolError =
  | { code: CsvSplitErrorCode; field: 'source' | 'batch' }
  | { code: 'fileSize' | 'fileRead'; field: 'file' }
  | { code: 'zip'; field: 'zip' }

export function CsvSplitter() {
  const t = useTranslations('csvSplitter')
  const common = useTranslations('workbench')
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState('')
  const [delimiter, setDelimiter] = useState<CsvSplitDelimiter>(',')
  const [batchSize, setBatchSize] = useState(initialBatchSize)
  const [result, setResult] = useState<ReturnType<typeof splitCsv>>()
  const [selected, setSelected] = useState(0)
  const [busy, setBusy] = useState<'file' | 'zip'>()
  const [error, setError] = useState<ToolError>()
  const fileRef = useRef<HTMLInputElement>(null)
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const batchRef = useRef<HTMLInputElement>(null)
  const part = result?.parts[selected]

  function clearResult() {
    setResult(undefined)
    setSelected(0)
    setError(undefined)
  }

  function fill(nextSource: string, nextBatchSize: string) {
    clearResult()
    setSource(nextSource)
    setFileName('')
    setDelimiter(',')
    setBatchSize(nextBatchSize)
    sourceRef.current?.focus()
  }

  async function readFile(file: File) {
    clearResult()
    if (file.size > csvFileByteLimit) {
      setError({ code: 'fileSize', field: 'file' })
      return
    }
    setBusy('file')
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      setSource(text)
      setFileName(file.name)
    } catch {
      setError({ code: 'fileRead', field: 'file' })
    } finally {
      setBusy(undefined)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    clearResult()
    try {
      setResult(splitCsv(source, delimiter, batchSize.trim()))
    } catch (caught) {
      const code = caught instanceof CsvSplitError ? caught.code : 'invalid'
      const forBatch = code === 'batchSize' || code === 'tooManyParts' || code === 'outputLimit'
      setError({ code, field: forBatch ? 'batch' : 'source' })
      const invalidInput = forBatch ? batchRef : sourceRef
      invalidInput.current?.focus()
    }
  }

  async function downloadZip() {
    if (!result) return
    setError(undefined)
    setBusy('zip')
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      for (const item of result.parts) zip.file(item.filename, item.text)
      downloadBlob(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), 'csv-parts.zip')
    } catch {
      setError({ code: 'zip', field: 'zip' })
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <Workbench toolId="csv-splitter">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t('sourcePanel')}>
          <form onSubmit={submit}>
            <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <input ref={fileRef} type="file" accept=".csv,text/csv" hidden
                  onChange={event => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ''
                    if (file) void readFile(file)
                  }} />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}
                  aria-describedby={error?.field === 'file' ? 'csv-split-error' : fileName ? 'csv-split-filename' : undefined}>
                  {t('file')}
                </Button>
                {fileName && <bdi id="csv-split-filename" className="min-w-0 break-all text-sm text-muted-foreground">{fileName}</bdi>}
              </div>
              <Field label={t('source')} htmlFor="csv-split-source">
                <Textarea id="csv-split-source" ref={sourceRef} dir="ltr" value={source}
                  className="h-48 field-sizing-fixed font-mono" wrap="off"
                  aria-invalid={error?.field === 'source' || undefined}
                  aria-describedby={error?.field === 'source' ? 'csv-split-hint csv-split-error' : 'csv-split-hint'}
                  onChange={event => {
                    setSource(event.target.value)
                    setFileName('')
                    clearResult()
                  }} />
                <p id="csv-split-hint" className="text-xs text-muted-foreground">{t('hint')}</p>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('delimiter')} htmlFor="csv-split-delimiter">
                  <select id="csv-split-delimiter" className={selectClass} value={delimiter}
                    onChange={event => { setDelimiter(event.target.value as CsvSplitDelimiter); clearResult() }}>
                    <option value=",">{t('comma')}</option>
                    <option value=";">{t('semicolon')}</option>
                  </select>
                </Field>
                <Field label={t('batchSize')} htmlFor="csv-split-batch">
                  <Input id="csv-split-batch" ref={batchRef} dir="ltr" inputMode="numeric" value={batchSize}
                    aria-invalid={error?.field === 'batch' || undefined}
                    aria-describedby={error?.field === 'batch' ? 'csv-split-error' : undefined}
                    onChange={event => { setBatchSize(event.target.value); clearResult() }} />
                </Field>
              </div>
              {error && error.field !== 'zip' && <div id="csv-split-error"><ErrorMessage>{t(`errors.${error.code}`)}</ErrorMessage></div>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit">{t('split')}</Button>
                <Button type="button" variant="outline" onClick={() => fill(example, '2')}>{common('example')}</Button>
                <Button type="button" variant="outline" onClick={() => fill('', initialBatchSize)}>{common('clear')}</Button>
              </div>
            </fieldset>
            <p role="status" className="mt-2 text-sm text-muted-foreground empty:hidden">{busy === 'file' ? t('reading') : ''}</p>
          </form>
        </Panel>
        <Panel title={t('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {result ? t('summary', { records: result.recordCount, parts: result.parts.length }) : t('empty')}
          </p>
          {part && result && <>
            <Field label={t('part')} htmlFor="csv-split-part">
              <select id="csv-split-part" className={selectClass} dir="ltr" value={selected} disabled={Boolean(busy)}
                onChange={event => setSelected(Number(event.target.value))}>
                {result.parts.map((item, index) => <option key={item.filename} value={index}>{item.filename}</option>)}
              </select>
            </Field>
            <Field label={t('preview')} htmlFor="csv-split-preview">
              <Textarea id="csv-split-preview" className="h-48 field-sizing-fixed font-mono" dir="ltr" wrap="off" readOnly value={part.preview}
                aria-describedby="csv-split-range" />
              <p id="csv-split-range" className="text-xs text-muted-foreground">
                {t('range', { first: part.firstRecord, last: part.lastRecord })}
                {part.preview !== part.text && ` ${t('previewLimit')}`}
              </p>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={Boolean(busy)}
                onClick={() => downloadText(part.text, part.filename, 'text/csv;charset=utf-8')}>{t('downloadPart')}</Button>
              <Button type="button" variant="outline" aria-disabled={busy === 'zip' || undefined} aria-busy={busy === 'zip' || undefined}
                onClick={() => { if (!busy) void downloadZip() }}>{t('downloadZip')}</Button>
            </div>
            <p role="status" className="text-sm text-muted-foreground empty:hidden">{busy === 'zip' ? t('packing') : ''}</p>
            {error?.field === 'zip' && <ErrorMessage>{t('errors.zip')}</ErrorMessage>}
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
