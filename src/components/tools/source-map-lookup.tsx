import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { lookupSourceMap, readSourceMapFile, sourceMapExample, SourceMapError } from '@/lib/source-map-lookup'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'source-map-lookup'
const errorId = `${id}-error`
const positionHintId = `${id}-position-hint`
const mapHintId = `${id}-map-hint`
const actionsClass = 'flex flex-wrap gap-2 [&_button]:h-auto [&_button]:min-h-10 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:wrap-anywhere'

type Result = ReturnType<typeof lookupSourceMap>

function LookupResult({ result }: { result: Result }) {
  const t = useTranslations('sourceMapLookup')
  const { report, excerpt } = result
  const { generated, original } = report
  const rows = [
    ...(original ? [
      { label: t('source'), value: original.source || t('unknownSource') },
      { label: t('originalPosition'), value: `${original.line}:${original.column}`, position: true },
      { label: t('sourceRoot'), value: original.sourceRoot },
      { label: t('symbol'), value: original.name },
    ] : []),
    { label: t('requested'), value: `${generated.line}:${generated.column}`, position: true },
    { label: t('generatedFile'), value: generated.file },
    { label: t('segment'), value: generated.segmentColumn === null ? null : `${generated.line}:${generated.segmentColumn}`, position: true },
  ]

  return (
    <>
      <dl className="grid grid-cols-1 gap-2 text-sm @min-[24rem]:grid-cols-2" data-testid="source-map-result">
        {rows.map(({ label, value, position }) => {
          if (!value) return null
          const preview = value.length > 512 ? `${value.slice(0, 512).replace(/[\uD800-\uDBFF]$/, '')}…` : value
          return (
            <div className="min-w-0 space-y-1 rounded-md border bg-muted/30 p-2.5" key={label}>
              <dt className="wrap-anywhere text-muted-foreground">{label}</dt>
              <dd className="wrap-anywhere font-medium"><bdi dir={position ? 'ltr' : 'auto'}>{preview}</bdi></dd>
            </div>
          )
        })}
      </dl>
      {excerpt !== null && (
        <figure className="space-y-2">
          <figcaption id={`${id}-excerpt`} className="text-sm font-medium">{t('excerpt')}</figcaption>
          <pre role="region" tabIndex={0} aria-labelledby={`${id}-excerpt`} dir="ltr"
            className="max-h-28 overflow-auto rounded-md border bg-muted/30 p-2.5 text-xs whitespace-pre-wrap wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring"
          >{excerpt || '\u00a0'}</pre>
        </figure>
      )}
      <Output value={`${JSON.stringify(report, null, 2)}\n`} label={t('report')}
        showPreview={false} filename="source-map-position.json" mimeType="application/json;charset=utf-8" actionsClassName={actionsClass} />
    </>
  )
}

export default function SourceMapLookup() {
  const locale = useLocale()
  const t = useTranslations('sourceMapLookup')
  const w = useTranslations('workbench')
  const [text, setText] = useState('')
  const [line, setLine] = useState('1')
  const [column, setColumn] = useState('1')
  const [result, setResult] = useState<Result>()
  const [issue, setIssue] = useState<SourceMapError>()
  const [reading, setReading] = useState(false)
  const mapInput = useRef<HTMLTextAreaElement>(null)
  const lineInput = useRef<HTMLInputElement>(null)
  const columnInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileButton = useRef<HTMLButtonElement>(null)
  const fileRequest = useRef(0)

  function resetResult() {
    setResult(undefined)
    setIssue(undefined)
  }

  function changeMap(value: string) {
    fileRequest.current++
    setReading(false)
    setText(value)
    resetResult()
  }

  function loadExample(useExample: boolean) {
    changeMap(useExample ? sourceMapExample : '')
    setLine('1')
    setColumn(useExample ? '4' : '1')
    mapInput.current?.focus()
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    const request = ++fileRequest.current
    setReading(true)
    resetResult()
    try {
      const contents = await readSourceMapFile(file)
      if (request === fileRequest.current) {
        setText(contents)
        mapInput.current?.focus()
      }
    } catch (error) {
      if (!(error instanceof SourceMapError)) throw error
      if (request === fileRequest.current) {
        setIssue(error)
        fileButton.current?.focus()
      }
    } finally {
      if (request === fileRequest.current) setReading(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    resetResult()
    try {
      setResult(lookupSourceMap(text, line, column))
    } catch (error) {
      if (!(error instanceof SourceMapError)) throw error
      setIssue(error)
      const control = { map: mapInput, line: lineInput, column: columnInput, file: fileButton }[error.field]
      control.current?.focus()
    }
  }

  const describedBy = (field: SourceMapError['field'], hintId?: string) =>
    [hintId, issue?.field === field ? errorId : undefined].filter(Boolean).join(' ') || undefined
  const status = import.meta.env.SSR ? w('loadingTool') : reading ? t('reading')
    : result ? t(result.report.original ? 'found' : 'unmapped') : t('waiting')

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 pr-6 sm:pr-8 md:pr-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <form noValidate onSubmit={submit}>
            <fieldset disabled={import.meta.env.SSR} className="min-w-0 space-y-3">
              <Field label={t('map')} htmlFor={`${id}-map`}>
                <Textarea id={`${id}-map`} ref={mapInput} dir="ltr" spellCheck={false}
                  autoCapitalize="off" autoCorrect="off" autoComplete="off"
                  className="h-28 field-sizing-fixed font-mono md:h-44" value={text}
                  onChange={event => changeMap(event.target.value)}
                  aria-invalid={issue?.field === 'map' || undefined} aria-describedby={describedBy('map', mapHintId)}
                />
                <p id={mapHintId} className="text-xs text-muted-foreground">{t('mapHint')}</p>
              </Field>
              <input id={`${id}-file`} type="file" accept=".map,.json,application/json" hidden ref={fileInput} onChange={openFile} />
              <div className={actionsClass}>
                <Button type="button" variant="outline" ref={fileButton} onClick={() => fileInput.current?.click()}
                  aria-invalid={issue?.field === 'file' || undefined} aria-describedby={describedBy('file', mapHintId)}
                >{t('open')}</Button>
              </div>
              <div className="grid grid-cols-2 items-end gap-3">
                <Field label={t('line')} htmlFor={`${id}-line`}>
                  <Input id={`${id}-line`} ref={lineInput} dir="ltr" inputMode="numeric" className="font-mono" value={line}
                    onChange={event => { setLine(event.target.value); resetResult() }}
                    aria-invalid={issue?.field === 'line' || undefined} aria-describedby={describedBy('line', positionHintId)}
                  />
                </Field>
                <Field label={t('column')} htmlFor={`${id}-column`}>
                  <Input id={`${id}-column`} ref={columnInput} dir="ltr" inputMode="numeric" className="font-mono" value={column}
                    onChange={event => { setColumn(event.target.value); resetResult() }}
                    aria-invalid={issue?.field === 'column' || undefined} aria-describedby={describedBy('column', positionHintId)}
                  />
                </Field>
              </div>
              <p id={positionHintId} className="text-xs text-muted-foreground">{t('positionHint')}</p>
              {issue && <div id={errorId}><ErrorMessage>{issue.mappingLine === undefined
                ? t(`errors.${issue.code}`)
                : t('errors.mapping', { line: new Intl.NumberFormat(locale).format(issue.mappingLine) })}</ErrorMessage></div>}
              <div className={actionsClass}>
                <Button type="submit" disabled={reading}>{t('lookup')}</Button>
                <Button type="button" variant="outline" onClick={() => loadExample(true)}>{w('example')}</Button>
                <Button type="button" variant="ghost" onClick={() => loadExample(false)}>{w('clear')}</Button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <Panel title={w('output')} className="@container max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <p role="status" className={result ? 'text-sm font-medium' : 'text-sm text-muted-foreground'}>{status}</p>
          {result && <LookupResult result={result} />}
        </Panel>
      </div>
    </Workbench>
  )
}
