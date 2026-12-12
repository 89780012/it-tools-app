import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { createWavTrimExample, planWavTrim, readWavTrimSource, WAV_TIME_MAX_LENGTH, WavTrimError } from '@/lib/wav-audio-trimmer'
import { WAV_MAX_BYTES, WAV_MAX_CHUNKS, WavError } from '@/lib/wav-file-inspector'
import { downloadBlob, ErrorMessage, Field, Panel, Workbench } from './workbench'

const id = 'wav-audio-trimmer'
const mimeType = 'audio/wav'
type Source = {
  file: Blob
  name: string
  format: ReturnType<typeof readWavTrimSource>
}
type Clip = { file: Blob; frameCount: number; duration: number }
type Issue = WavError | WavTrimError | 'read' | 'missing' | 'emptyFile'

function AudioPreview({ file, label }: { file: Blob; label: string }) {
  const t = useTranslations('wavTrimmer')
  const [url, setUrl] = useState('')
  const [failedUrl, setFailedUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">{label}</p>
      <audio key={url} aria-label={label} className="w-full" dir="ltr" controls preload="metadata"
        src={url || undefined} onError={() => setFailedUrl(url)} />
      {url && failedUrl === url && <p role="status" className="text-sm text-muted-foreground">{t('previewUnavailable')}</p>}
    </div>
  )
}

export default function WavAudioTrimmer() {
  const t = useTranslations('wavTrimmer')
  const shared = useTranslations('workbench')
  const wavErrors = useTranslations('wavInspector.errors')
  const locale = useLocale()
  const numbers = new Intl.NumberFormat(locale)
  const seconds = new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', maximumSignificantDigits: 8 })
  const inputRef = useRef<HTMLInputElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const startRef = useRef<HTMLInputElement>(null)
  const endRef = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [source, setSource] = useState<Source>()
  const [clip, setClip] = useState<Clip>()
  const [issue, setIssue] = useState<Issue>()
  const [reading, setReading] = useState(false)
  const [start, setStart] = useState('0')
  const [end, setEnd] = useState('')
  const invalidField = issue instanceof WavTrimError ? issue.field : issue ? 'file' : undefined
  const limits = { size: numbers.format(WAV_MAX_BYTES / (1024 * 1024)), chunks: numbers.format(WAV_MAX_CHUNKS) }

  function reset() {
    const current = ++request.current
    setSource(undefined)
    setClip(undefined)
    setIssue(undefined)
    setReading(false)
    setStart('0')
    setEnd('')
    return current
  }

  function accept(file: Blob, bytes: Uint8Array, name: string) {
    const format = readWavTrimSource(bytes)
    if (format.sampleFrames === 0) {
      setIssue('emptyFile')
      return
    }
    setSource({ file, format, name })
  }

  async function load(file: File) {
    const current = reset()
    if (file.size > WAV_MAX_BYTES) {
      setIssue(new WavError('size'))
      return
    }
    setReading(true)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (current === request.current) {
        accept(new Blob([file], { type: mimeType }), bytes, file.name)
      }
    } catch (cause) {
      if (current === request.current) setIssue(cause instanceof WavError ? cause : 'read')
    } finally {
      if (current === request.current) setReading(false)
    }
  }

  function trim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setClip(undefined)
    if (!source) {
      setIssue(issue ?? 'missing')
      chooseRef.current?.focus()
      return
    }
    try {
      const plan = planWavTrim(source.format, start, end)
      const samples = source.file.slice(plan.startByte, plan.endByte)
      const file = new Blob([plan.header, samples, plan.padding], { type: mimeType })
      setClip({ file, duration: plan.duration, frameCount: plan.frameCount })
      setIssue(undefined)
    } catch (cause) {
      if (!(cause instanceof WavTrimError)) throw cause
      setIssue(cause)
      const fieldRef = cause.field === 'start' ? startRef : endRef
      fieldRef.current?.focus()
    }
  }

  function changeTime(field: 'start' | 'end', value: string) {
    if (field === 'start') setStart(value)
    else setEnd(value)
    setClip(undefined)
    if (issue instanceof WavTrimError) setIssue(undefined)
  }

  let errorText = ''
  if (issue instanceof WavError) {
    errorText = wavErrors(issue.code, { ...limits, offset: numbers.format(issue.offset) })
  } else if (issue instanceof WavTrimError) {
    errorText = t(`errors.${issue.code}`)
  } else if (issue) {
    errorText = t(`errors.${issue}`)
  }
  const errorMessage = errorText && (
    <div id={`${id}-error`}><ErrorMessage>{errorText}</ErrorMessage></div>
  )

  function describedBy(field: 'file' | 'start' | 'end') {
    const hint = field === 'file' ? 'file-hint' : 'time-hint'
    return `${id}-${hint}${invalidField === field ? ` ${id}-error` : ''}`
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={trim}>
            <input type="file" ref={inputRef} hidden accept=".wav,.wave,audio/wav,audio/x-wav"
              onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void load(file)
              }} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" ref={chooseRef}
                aria-describedby={describedBy('file')} aria-invalid={invalidField === 'file' || undefined}
                onClick={() => inputRef.current?.click()}>{t('choose')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                reset()
                const bytes = createWavTrimExample()
                accept(new Blob([bytes], { type: mimeType }), bytes, t('exampleName'))
                setStart('0.25')
                setEnd('0.75')
              }}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                reset()
                chooseRef.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
            <p id={`${id}-file-hint`} className="text-sm text-muted-foreground">{t('fileHint', limits)}</p>
            {invalidField === 'file' && errorMessage}
            {reading && <p role="status" className="text-sm text-muted-foreground">{t('reading')}</p>}
            {source && (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm wrap-anywhere">
                  <bdi className="min-w-0 font-medium">{source.name}</bdi>
                  <span className="text-muted-foreground">
                    {t('sourceInfo', {
                      duration: seconds.format(source.format.sampleFrames / source.format.sampleRateHz),
                      rate: numbers.format(source.format.sampleRateHz),
                      channels: numbers.format(source.format.channels),
                    })}
                  </span>
                </p>
                <AudioPreview file={source.file} label={t('sourcePreview')} />
              </>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {(['start', 'end'] as const).map(field => (
                <Field key={field} htmlFor={`${id}-${field}`} label={t(field)}>
                  <Input ref={field === 'start' ? startRef : endRef} id={`${id}-${field}`}
                    type="text" inputMode="decimal" dir="ltr" maxLength={WAV_TIME_MAX_LENGTH}
                    value={field === 'start' ? start : end}
                    aria-invalid={invalidField === field || undefined} aria-describedby={describedBy(field)}
                    onChange={event => changeTime(field, event.currentTarget.value)} />
                  {invalidField === field && errorMessage}
                </Field>
              ))}
            </div>
            <p id={`${id}-time-hint`} className="text-sm text-muted-foreground">{t('timeHint')}</p>
            <Button type="submit" disabled={reading}>{t('trim')}</Button>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {clip ? t('clipInfo', { duration: seconds.format(clip.duration), frames: numbers.format(clip.frameCount) }) : t('empty')}
          </p>
          {clip && (
            <>
              <AudioPreview file={clip.file} label={t('clipPreview')} />
              <Button type="button" variant="outline" onClick={() => downloadBlob(clip.file, 'trimmed.wav')}>
                <Download aria-hidden="true" />{t('download')}
              </Button>
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
