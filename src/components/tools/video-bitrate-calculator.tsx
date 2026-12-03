import { useState, type FormEvent } from 'react'
import { Copy, Download } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  calculateVideoBitrate, DURATION_UNITS, SIZE_UNITS, VIDEO_MODES,
  type VideoField, type VideoInput, type VideoResult,
} from '@/lib/video-bitrate-calculator'
import { downloadText, ErrorMessage, Field, Panel, Workbench } from './workbench'

const id = 'video-bitrate-calculator'
const initial: VideoInput = {
  mode: 'estimateSize', duration: '', durationUnit: 'minutes', video: '', audio: '', size: '', sizeUnit: 'MB',
}
const example: VideoInput = { ...initial, duration: '10', video: '4000', audio: '128', size: '300' }
type Choice = 'mode' | 'durationUnit' | 'sizeUnit'

function VideoReport({ input, result }: { input: VideoInput; result: Extract<VideoResult, { ok: true }> }) {
  const t = useTranslations('videoBitrate')
  const shared = useTranslations('workbench')
  const formatter = new Intl.NumberFormat(useLocale(), { maximumSignificantDigits: 8 })
  const [notice, setNotice] = useState<'copied' | 'copyError'>()
  const isSize = input.mode === 'estimateSize'
  const results = [
    { label: t(isSize ? 'estimatedSize' : 'videoBudget'), value: formatter.format(result.value), unit: isSize ? input.sizeUnit : 'kb/s' },
    { label: t('totalBitrate'), value: formatter.format(result.totalBitrate), unit: 'kb/s' },
  ]
  const report = [
    t(`options.${input.mode}`),
    `${t('duration')}: ${input.duration.trim()} ${t(`options.${input.durationUnit}`)}`,
    `${t('audio')}: ${input.audio.trim()}`,
    isSize ? `${t('video')}: ${input.video.trim()}` : `${t('size')}: ${input.size.trim()} ${input.sizeUnit}`,
    ...results.map(metric => `${metric.label}: ${metric.value} ${metric.unit}`),
    t('approximation'),
  ].join('\n')

  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        {results.map((metric, index) => (
          <div key={metric.label} className="min-w-0 space-y-1 rounded-md border bg-muted/40 p-3">
            <dt className="text-sm text-muted-foreground">{metric.label}</dt>
            <dd className="break-words text-lg font-semibold tabular-nums" data-testid={index === 0 ? 'video-result' : 'total-bitrate'}>
              <bdi dir="ltr">{metric.value} {metric.unit}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground max-sm:rtl:pr-10">{t('approximation')}</p>
      <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
        <Button type="button" variant="outline" onClick={async () => {
          try {
            await navigator.clipboard.writeText(report)
            setNotice('copied')
          } catch {
            setNotice('copyError')
          }
        }}><Copy />{shared('copy')}</Button>
        <Button type="button" variant="outline" onClick={() => downloadText(report, `${id}.txt`)}>
          <Download />{shared('download')}
        </Button>
        <span role="status" className="self-center text-sm text-muted-foreground">
          {notice === 'copied' ? shared('copied') : notice && t('copyError')}
        </span>
      </div>
    </>
  )
}

export function VideoBitrateCalculator() {
  const t = useTranslations('videoBitrate')
  const shared = useTranslations('workbench')
  const [input, setInput] = useState(initial)
  const [result, setResult] = useState<VideoResult>()
  const failure = result?.ok === false ? result : undefined
  const success = result?.ok === true ? result : undefined
  const isSize = input.mode === 'estimateSize'

  function update(next: VideoInput) {
    setInput(next)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateVideoBitrate(input)
    setResult(next)
    if (!next.ok) event.currentTarget.querySelector<HTMLInputElement>(`[name="${next.field}"]`)?.focus()
  }

  function numberField(field: VideoField) {
    const invalid = failure?.field === field
    return (
      <Field label={t(field)} htmlFor={`${id}-${field}`}>
        <Input id={`${id}-${field}`} name={field} value={input[field]} required
          maxLength={32} inputMode="decimal" dir="ltr" aria-invalid={invalid || undefined}
          aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ''}`}
          onChange={event => update({ ...input, [field]: event.target.value })} />
      </Field>
    )
  }

  function choiceField<FieldName extends Choice>(field: FieldName, options: readonly VideoInput[FieldName][]) {
    return (
      <Field label={t(field)} htmlFor={`${id}-${field}`}>
        <select id={`${id}-${field}`} value={input[field]} dir={field === 'sizeUnit' ? 'ltr' : undefined}
          className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onChange={event => update({ ...input, [field]: event.target.value })}>
          {options.map(option => (
            <option key={option} value={option}>{field === 'sizeUnit' ? option : t(`options.${option}`)}</option>
          ))}
        </select>
      </Field>
    )
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            {choiceField('mode', VIDEO_MODES)}
            <div className="grid grid-cols-2 gap-3">
              {numberField('duration')}
              {choiceField('durationUnit', DURATION_UNITS)}
              {numberField('audio')}
              {isSize ? numberField('video') : numberField('size')}
            </div>
            {choiceField('sizeUnit', SIZE_UNITS)}
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t('hint')}</p>
            {failure && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${failure.error}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update({ ...example, mode: input.mode })}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => update({ ...initial, mode: input.mode })}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <p role="status" className={success ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {t(success ? 'ready' : 'emptyResult')}
          </p>
          {success && <VideoReport input={input} result={success} />}
        </Panel>
      </div>
    </Workbench>
  )
}
