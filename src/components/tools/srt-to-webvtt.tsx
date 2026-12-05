import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { SRT_MAX_LENGTH, SrtError } from '@/lib/srt'
import { SRT_TO_WEBVTT_EXAMPLE, srtToWebVtt } from '@/lib/srt-to-webvtt'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

// A valid UTF-8 file can use up to three bytes per UTF-16 code unit.
const maxFileBytes = SRT_MAX_LENGTH * 3
type FileError = 'fileSize' | 'fileRead' | 'fileEncoding'

export default function SrtToWebVtt() {
  const t = useTranslations('srtToWebVtt')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const id = useId()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const requestId = useRef(0)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof srtToWebVtt>>()
  const [error, setError] = useState<SrtError | FileError>()
  const [reading, setReading] = useState(false)

  function updateSource(value: string) {
    ++requestId.current
    setReading(false)
    setSource(value)
    setError(undefined)
    setResult(undefined)
  }

  async function importSrt(file: File) {
    updateSource('')
    const current = requestId.current
    if (file.size > maxFileBytes) {
      setError('fileSize')
      return
    }
    setReading(true)
    try {
      const bytes = await file.arrayBuffer()
      if (current !== requestId.current) return
      try {
        updateSource(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
        sourceRef.current?.focus()
      } catch {
        setError('fileEncoding')
      }
    } catch {
      if (current === requestId.current) setError('fileRead')
    } finally {
      if (current === requestId.current) setReading(false)
    }
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    setError(undefined)
    try {
      setResult(srtToWebVtt(source))
    } catch (caught) {
      if (!(caught instanceof SrtError)) throw caught
      setResult(undefined)
      setError(caught)
      sourceRef.current?.focus()
    }
  }

  const sourceError = error instanceof SrtError
  const fileError = typeof error === 'string'
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const errorMessage = sourceError
    ? t(`errors.${error.code}`, { cue: number.format(error.cue) })
    : fileError ? t(`errors.${error}`) : undefined

  return (
    <Workbench toolId="srt-to-webvtt">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={convert} className="space-y-4">
            <Field label={t('source')} htmlFor={id}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea
                id={id}
                ref={sourceRef}
                value={source}
                onChange={event => updateSource(event.target.value)}
                dir="ltr"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                aria-describedby={sourceError ? `${hintId} ${errorId}` : hintId}
                aria-invalid={sourceError || undefined}
                className="h-64 field-sizing-fixed font-mono text-sm"
              />
            </Field>
            <input
              type="file"
              accept=".srt"
              hidden
              ref={fileRef}
              data-testid="srt-file"
              onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void importSrt(file)
              }}
            />
            {errorMessage && <div id={errorId}><ErrorMessage>{errorMessage}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
              <Button type="submit" disabled={reading}>{t('convert')}</Button>
              <Button type="button" variant="outline" aria-describedby={fileError ? errorId : undefined}
                onClick={() => fileRef.current?.click()}>
                {t('file')}
              </Button>
              <Button type="button" variant="outline" onClick={() => updateSource(SRT_TO_WEBVTT_EXAMPLE)}>
                {shared('example')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => { updateSource(''); sourceRef.current?.focus() }}>
                {shared('clear')}
              </Button>
            </div>
            <p role="status" className="text-sm text-muted-foreground" hidden={!reading}>
              {reading ? t('reading') : ''}
            </p>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <p role="status" className="text-sm text-muted-foreground">
            {result ? t('summary', { count: number.format(result.count) }) : t('emptyResult')}
          </p>
          {result && (
            <Output
              value={result.output}
              label={t('output')}
              filename="subtitles.vtt"
              mimeType="text/vtt;charset=utf-8"
              fixedHeight
              actionsClassName="max-sm:rtl:pr-10"
            />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
