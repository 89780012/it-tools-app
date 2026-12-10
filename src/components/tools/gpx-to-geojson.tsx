import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { convertGpx, gpxExample, gpxFileLimit, gpxPointLimit, gpxTextLimit } from '@/lib/gpx-to-geojson'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'gpx-to-geojson'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
type Conversion = ReturnType<typeof convertGpx>
type FileError = 'fileLimit' | 'fileRead' | 'fileEncoding'

export default function GpxToGeoJson() {
  const t = useTranslations('gpxToGeoJson')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const textarea = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileButton = useRef<HTMLButtonElement>(null)
  const fileRead = useRef(0)
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState('')
  const [isReading, setIsReading] = useState(false)
  const [fileError, setFileError] = useState<FileError>()
  const [result, setResult] = useState<Conversion>()
  const success = result?.ok ? result : undefined
  const failure = result?.ok === false ? result : undefined
  const error = fileError
    ? t(`errors.${fileError}`)
    : failure && t(`errors.${failure.error}`, {
      limit: numbers.format(gpxTextLimit),
      points: numbers.format(gpxPointLimit),
      ...('index' in failure && { index: numbers.format(failure.index) }),
    })

  function updateSource(value: string) {
    fileRead.current++
    setSource(value)
    setFileName('')
    setIsReading(false)
    setFileError(undefined)
    setResult(undefined)
  }

  function setExampleOrClear(value: string) {
    updateSource(value)
    textarea.current?.focus()
  }

  async function openFile(file: File) {
    updateSource('')
    const read = fileRead.current
    setFileName(file.name)

    function report(error: FileError) {
      if (read !== fileRead.current) return
      setFileError(error)
      fileButton.current?.focus()
    }

    if (file.size > gpxFileLimit) {
      report('fileLimit')
      return
    }
    setIsReading(true)
    try {
      const bytes = await file.arrayBuffer()
      if (read !== fileRead.current) return
      try {
        setSource(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      } catch {
        report('fileEncoding')
      }
    } catch {
      report('fileRead')
    } finally {
      if (read === fileRead.current) setIsReading(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isReading || fileError) return
    const next = convertGpx(source)
    setResult(next)
    if (!next.ok) textarea.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <div>
              <input ref={fileInput} type="file" hidden accept=".gpx,.xml,application/gpx+xml,application/xml,text/xml"
                onChange={event => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) void openFile(file)
                }} />
              <Button ref={fileButton} type="button" variant="outline" onClick={() => fileInput.current?.click()}
                aria-describedby={fileError ? errorId : undefined}>{t('openFile')}</Button>
              {fileName && (
                <p role="status" className="mt-2 break-all text-sm text-muted-foreground">
                  {isReading ? t('reading') : <bdi>{fileName}</bdi>}
                </p>
              )}
            </div>
            <Field label={t('source')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea id={sourceId} ref={textarea} value={source} dir="ltr" required spellCheck={false}
                autoCapitalize="off" autoCorrect="off" className="h-64 field-sizing-fixed font-mono"
                aria-invalid={failure ? true : undefined} aria-describedby={failure ? `${hintId} ${errorId}` : hintId}
                onChange={event => updateSource(event.currentTarget.value)} />
            </Field>
            {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={isReading || Boolean(fileError)}>{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={() => setExampleOrClear(gpxExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => setExampleOrClear('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {success ? t('converted', { features: numbers.format(success.features.length), points: numbers.format(success.points) }) : t('empty')}
          </p>
          {success && (
            <Output value={JSON.stringify({ type: 'FeatureCollection', features: success.features }, null, 2)}
              label={t('output')} filename="converted.geojson" mimeType="application/geo+json;charset=utf-8" fixedHeight />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
