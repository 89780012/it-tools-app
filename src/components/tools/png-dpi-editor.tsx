import { useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { PNG_EXAMPLE, PNG_MAX_BYTES, PNG_MAX_CHUNKS, PngError } from '@/lib/png-chunk-inspector'
import { MAX_PNG_DPI, METERS_PER_INCH, MIN_PNG_DPI, PngDensityError, readPngDensity, writePngDensity } from '@/lib/png-dpi-editor'
import { downloadBlob, ErrorMessage, Field, Panel, Workbench } from './workbench'

const id = 'png-dpi-editor'
type Source = { name: string; png: ReturnType<typeof readPngDensity> }
type Issue = PngError | PngDensityError | 'read' | 'missing'

export default function PngDpiEditor() {
  const locale = useLocale()
  const t = useTranslations('pngDpiEditor')
  const shared = useTranslations('workbench')
  const pngErrors = useTranslations('pngChunkInspector.errors')
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 })
  const centimeters = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 })
  const fileControl = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const dpiControl = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [source, setSource] = useState<Source>()
  const [dpi, setDpi] = useState('')
  const [result, setResult] = useState<ReturnType<typeof writePngDensity>>()
  const [issue, setIssue] = useState<Issue>()
  const [reading, setReading] = useState(false)

  const limits = { size: numbers.format(PNG_MAX_BYTES / (1024 * 1024)), chunks: numbers.format(PNG_MAX_CHUNKS) }
  const range = { min: numbers.format(MIN_PNG_DPI), max: numbers.format(MAX_PNG_DPI) }
  const invalidField = issue instanceof PngDensityError && issue.code === 'dpi' ? 'dpi' : issue ? 'file' : undefined

  function reset() {
    const current = ++request.current
    setSource(undefined)
    setDpi('')
    setResult(undefined)
    setIssue(undefined)
    setReading(false)
    return current
  }

  async function load(file: File) {
    const current = reset()
    if (file.size > PNG_MAX_BYTES) {
      setIssue(new PngError('size'))
      return
    }
    setReading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (current === request.current) setSource({ name: file.name, png: readPngDensity(bytes) })
    } catch (cause) {
      if (current === request.current) {
        setIssue(cause instanceof PngError || cause instanceof PngDensityError ? cause : 'read')
      }
    } finally {
      if (current === request.current) setReading(false)
    }
  }

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!source) {
      setIssue(issue ?? 'missing')
      choose.current?.focus()
      return
    }
    try {
      setResult(writePngDensity(source.png, dpi))
      setIssue(undefined)
    } catch (cause) {
      if (!(cause instanceof PngDensityError)) throw cause
      setResult(undefined)
      setIssue(cause)
      dpiControl.current?.focus()
    }
  }

  let errorText = ''
  if (issue instanceof PngError) {
    errorText = pngErrors(issue.code, { ...limits, offset: numbers.format(issue.offset) })
  } else if (issue instanceof PngDensityError) {
    errorText = t(`errors.${issue.code}`, { ...range, offset: numbers.format(issue.offset) })
  } else if (issue) {
    errorText = issue === 'read' ? pngErrors('read') : t('errors.missing')
  }
  const error = errorText && <div id={`${id}-error`}><ErrorMessage>{errorText}</ErrorMessage></div>
  const describedBy = (field: 'file' | 'dpi') =>
    `${id}-${field}-hint${invalidField === field ? ` ${id}-error` : ''}`

  function pair(x: number, y: number, separator = '×', format = numbers) {
    const value = `${format.format(x)} ${separator} ${format.format(y)}`
    // Keep the horizontal or width value first when interpolated in RTL text.
    return locale === 'ar' ? `\u2066${value}\u2069` : value
  }

  const density = source?.png.density
  const originalDensity = density
    ? density.unit === 'meter'
      ? t('knownDensity', {
        density: pair(density.x, density.y),
        dpi: pair(density.x * METERS_PER_INCH, density.y * METERS_PER_INCH),
      })
      : t('relativeDensity', { ratio: pair(density.x, density.y, ':') })
    : t('noDensity')

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={update}>
            <input ref={fileControl} type="file" hidden accept=".png,.apng,image/png,image/apng"
              onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void load(file)
              }} />
            <div className="flex flex-wrap gap-2">
              <Button ref={choose} type="button" variant="outline" aria-describedby={describedBy('file')}
                aria-invalid={invalidField === 'file' || undefined}
                onClick={() => fileControl.current?.click()}>{t('choose')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                reset()
                setSource({ name: t('exampleFile'), png: readPngDensity(PNG_EXAMPLE) })
                setDpi('300')
              }}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                reset()
                choose.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
            <p id={`${id}-file-hint`} className="text-sm text-muted-foreground">{t('fileHint', limits)}</p>
            {invalidField === 'file' && error}
            <div role="status" className="space-y-1 text-sm">
              {reading && <p className="text-muted-foreground">{t('reading')}</p>}
              {source && (
                <>
                  <p className="wrap-anywhere font-medium"><bdi>{source.name}</bdi></p>
                  <p data-testid="pixel-dimensions">{t('dimensions', { dimensions: pair(source.png.width, source.png.height) })}</p>
                  <p data-testid="original-density" className="text-muted-foreground">{originalDensity}</p>
                </>
              )}
            </div>
            <Field label={t('target')} htmlFor={`${id}-dpi`}>
              <Input ref={dpiControl} id={`${id}-dpi`} type="text" dir="ltr" inputMode="numeric"
                autoComplete="off" value={dpi}
                aria-invalid={invalidField === 'dpi' || undefined} aria-describedby={describedBy('dpi')}
                onChange={event => {
                  setDpi(event.currentTarget.value)
                  setResult(undefined)
                  if (invalidField === 'dpi') setIssue(undefined)
                }} />
              <p id={`${id}-dpi-hint`} className="text-sm text-muted-foreground">{t('dpiHint', range)}</p>
              {invalidField === 'dpi' && error}
            </Field>
            <Button type="submit" disabled={reading}>{t('update')}</Button>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status" className="space-y-2 text-sm">
            {result && source ? (
              <>
                <p className="text-lg font-semibold" data-testid="updated-density">
                  {t('updated', { dpi: numbers.format(result.dpi) })}
                </p>
                <p>{t('stored', { ppm: numbers.format(result.pixelsPerMeter) })}</p>
                <p data-testid="print-size">{t('printSize', {
                  dimensions: pair(
                    100 * source.png.width / result.pixelsPerMeter,
                    100 * source.png.height / result.pixelsPerMeter,
                    '×',
                    centimeters,
                  ),
                })}</p>
              </>
            ) : <p className="text-muted-foreground">{t('empty')}</p>}
          </div>
          {result && (
            <Button type="button" variant="outline" onClick={() => {
              downloadBlob(new Blob([result.bytes], { type: 'image/png' }), 'print-resolution.png')
            }}><Download aria-hidden="true" />{t('download')}</Button>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
