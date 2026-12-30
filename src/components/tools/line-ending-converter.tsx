import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  convertLineEndings, lineEndingBytes, lineEndings, mixedLineEndingExample,
  type FinalEnding, type LineEnding,
} from '@/lib/line-ending-converter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'line-ending-converter'
const errorId = `${id}-error`
const formats = Object.keys(lineEndings) as LineEnding[]
const finalOptions = ['keep', 'add', 'remove'] as const
const selectClass = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'

function ConvertedPreview({ text, target }: { text: string; target: LineEnding }) {
  const t = useTranslations('lineEndingConverter')
  const body = text.replace(/^\uFEFF/u, '')
  let end = Math.min(body.length, 800)
  // Keep surrogate pairs and CRLF together at the preview boundary.
  if (end < body.length && /[\uD800-\uDBFF\r]/.test(body[end - 1]) && /[\uDC00-\uDFFF\n]/.test(body[end])) end--
  const lines = body.slice(0, end).split(lineEndings[target])
  const hintId = `${id}-preview-hint`
  return (
    <div className="space-y-2">
      <h2 id={`${id}-preview`} className="text-sm font-medium">{t('preview')}</h2>
      <p id={hintId} className="text-xs text-muted-foreground">{t('previewHint')}</p>
      <pre dir="ltr" tabIndex={0} aria-labelledby={`${id}-preview`} aria-describedby={hintId}
        className="max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-md border bg-muted/40 p-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring">
        {lines.map((line, index) => <span key={index}>
          {line}
          {index < lines.length - 1 && <>
            <span aria-hidden="true" className="ms-1 rounded-sm bg-muted px-1 text-xs font-semibold text-foreground">{target}</span>{'\n'}
          </>}
        </span>)}
      </pre>
      {end < body.length && <p className="text-xs text-muted-foreground">{t('truncated')}</p>}
    </div>
  )
}

export default function LineEndingConverter() {
  const t = useTranslations('lineEndingConverter')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const [mode, setMode] = useState<'text' | 'file'>('text')
  const [text, setText] = useState('')
  const [file, setFile] = useState<File>()
  const [target, setTarget] = useState<LineEnding>('LF')
  const [final, setFinal] = useState<FinalEnding>('keep')
  const [result, setResult] = useState<ReturnType<typeof convertLineEndings>>()
  const [busy, setBusy] = useState(false)
  const pasteMode = useRef<HTMLInputElement>(null)
  const source = useRef<HTMLTextAreaElement>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [])

  const report = result?.ok ? result : undefined
  const error = result?.ok === false ? result.error : undefined
  const sourceHint = `${id}-${mode}-hint`
  const sourceDescription = error ? `${sourceHint} ${errorId}` : sourceHint

  function invalidate() {
    request.current++
    setBusy(false)
    setResult(undefined)
  }

  function loadExample() {
    invalidate()
    setMode('file')
    setFile(new File([mixedLineEndingExample], 'mixed-line-endings.txt', { type: 'text/plain' }))
  }

  function clear() {
    invalidate()
    setText('')
    setFile(undefined)
    setMode('text')
    setTarget('LF')
    setFinal('keep')
    pasteMode.current?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const current = ++request.current
    let next: ReturnType<typeof convertLineEndings>
    if (mode === 'text') {
      next = convertLineEndings(text, target, final)
    } else if (!file || !file.size) {
      next = { ok: false, error: 'empty' }
    } else if (file.size > lineEndingBytes) {
      next = { ok: false, error: 'tooLarge' }
    } else {
      setResult(undefined)
      setBusy(true)
      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (current !== request.current) return
        next = convertLineEndings(bytes, target, final)
      } catch {
        if (current !== request.current) return
        next = { ok: false, error: 'read' }
      }
      setBusy(false)
    }
    setResult(next)
    if (!next.ok) (mode === 'text' ? source : choose).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('sourceMode')}</legend>
              <div className="flex flex-wrap gap-2">
                {(['text', 'file'] as const).map(option => (
                  <label key={option} className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm has-checked:bg-muted/60">
                    <input ref={option === 'text' ? pasteMode : undefined} name={`${id}-mode`} type="radio"
                      checked={mode === option} className="size-4 shrink-0 accent-primary"
                      onChange={() => { invalidate(); setMode(option) }} />
                    {t(`modes.${option}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            {mode === 'text' ? (
              <Field label={t('text')} htmlFor={`${id}-source`}>
                <Textarea ref={source} id={`${id}-source`} value={text} dir="ltr" spellCheck={false} required
                  autoCapitalize="off" autoCorrect="off" aria-invalid={Boolean(error) || undefined}
                  aria-describedby={sourceDescription} className="h-36 field-sizing-fixed font-mono"
                  onChange={event => { invalidate(); setText(event.currentTarget.value) }} />
                <p id={sourceHint} className="text-sm text-muted-foreground">{t('textHint')}</p>
              </Field>
            ) : (
              <div className="space-y-2">
                <input ref={filePicker} type="file" hidden onChange={event => {
                  const selected = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (selected) { invalidate(); setFile(selected) }
                }} />
                <Button ref={choose} type="button" variant="outline" aria-describedby={sourceDescription}
                  onClick={() => filePicker.current?.click()}>{t('choose')}</Button>
                {file && <p role="status" className="wrap-anywhere text-sm"><bdi>{file.name}</bdi></p>}
                <p id={sourceHint} className="text-sm text-muted-foreground">{t('fileHint')}</p>
              </div>
            )}
            {error && <div id={errorId}><ErrorMessage>{t(`errors.${error}`)}</ErrorMessage></div>}
            <Field label={t('target')} htmlFor={`${id}-target`}>
              <select id={`${id}-target`} className={selectClass} value={target} onChange={event => {
                invalidate()
                setTarget(event.currentTarget.value as LineEnding)
              }}>
                {formats.map(format => <option key={format} value={format}>{t(`formats.${format}`)}</option>)}
              </select>
            </Field>
            <Field label={t('final')} htmlFor={`${id}-final`}>
              <select id={`${id}-final`} className={selectClass} value={final} onChange={event => {
                invalidate()
                setFinal(event.currentTarget.value as FinalEnding)
              }}>
                {finalOptions.map(option => <option key={option} value={option}>{t(`finalOptions.${option}`)}</option>)}
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { count: numbers.format(report.outputEndings), bytes: numbers.format(report.outputBytes) })
              : t(busy ? 'reading' : 'waiting')}
          </p>
          {report && <>
            <h2 className="text-sm font-medium">{t('original')}</h2>
            <dl className="grid grid-cols-3 gap-2">
              {formats.map(format => <div key={format} className="min-w-0 rounded-md border p-2 text-sm">
                <dt><bdi>{format}</bdi></dt>
                <dd className="wrap-anywhere font-medium tabular-nums"><bdi>{numbers.format(report.counts[format])}</bdi></dd>
              </div>)}
            </dl>
            <p className="text-sm text-muted-foreground">
              {t(report.finalEnding ? 'endsWithBreak' : 'noFinalBreak')}{report.bom && ` ${t('bom')}`}
            </p>
            {report.text && report.text !== '\uFEFF' ? <ConvertedPreview text={report.text} target={target} />
              : <p className="text-sm text-muted-foreground">{t('noPreview')}</p>}
            <Output value={report.text} allowEmpty filename="converted-line-endings.txt"
              label={t('output')} showPreview={false} />
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
