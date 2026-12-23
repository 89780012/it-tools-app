import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { parseServerTiming, ServerTimingError, serverTimingExample, serverTimingLimits, type ServerTimingMetric } from '@/lib/server-timing-analyzer'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'server-timing-analyzer'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const pageSize = 10

function TimingResults({ metrics }: { metrics: ServerTimingMetric[] }) {
  const t = useTranslations('serverTimingAnalyzer')
  const navigation = useTranslations('catalogNavigation')
  const number = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(0)
  const maxDuration = Math.max(...metrics.map(metric => metric.durationMs ?? 0))
  const pages = Math.ceil(metrics.length / pageSize)
  const visible = metrics.slice(page * pageSize, (page + 1) * pageSize)
  const json = useMemo(() => JSON.stringify({ metrics }, null, 2), [metrics])

  return (
    <>
      {maxDuration > 0 && <p className="text-sm text-muted-foreground">{t('scale')}</p>}
      <ul aria-label={t('metricList')} className="divide-y rounded-md border" role="list">
        {visible.map(({ name, durationMs, description, parameters }, index) => (
          <li key={page * pageSize + index} className="min-w-0 space-y-2 px-3 py-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <bdi dir="ltr" className="min-w-0 wrap-anywhere font-mono text-sm font-medium">{name}</bdi>
              <span className="text-sm tabular-nums text-muted-foreground" dir={durationMs === null ? 'auto' : 'ltr'}>
                {durationMs === null ? t('missing') : `${durationMs} ms`}
              </span>
            </div>
            {durationMs !== null && maxDuration > 0 && (
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${durationMs / maxDuration * 100}%` }} />
              </div>
            )}
            {description && <p dir="auto" className="wrap-anywhere whitespace-pre-wrap text-sm">{description}</p>}
            {parameters.length > 0 && (
              <details className="text-xs text-muted-foreground">
                <summary className="w-fit max-w-full cursor-pointer rounded-sm py-1 wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring">
                  {t('parameters')}
                </summary>
                <pre dir="ltr" className="mt-1 overflow-hidden rounded-md bg-muted p-2 wrap-anywhere whitespace-pre-wrap">{
                  parameters.map(param => `${param.name}=${JSON.stringify(param.value)}`).join('\n')
                }</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 0}
            onClick={() => setPage(page - 1)}>{navigation('previous')}</Button>
          <span role="status" className="text-sm text-muted-foreground">
            {t('page', { page: number.format(page + 1), pages: number.format(pages) })}
          </span>
          <Button type="button" variant="outline" size="sm" disabled={page + 1 === pages}
            onClick={() => setPage(page + 1)}>{navigation('next')}</Button>
        </div>
      )}
      <Output value={json} label={t('export')} filename="server-timing.json" mimeType="application/json"
        copyError={t('copyError')} showPreview={false} />
    </>
  )
}

export default function ServerTimingAnalyzer() {
  const t = useTranslations('serverTimingAnalyzer')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [metrics, setMetrics] = useState<ServerTimingMetric[]>()
  const [error, setError] = useState<ServerTimingError>()

  function update(value: string) {
    setSource(value)
    setError(undefined)
    setMetrics(undefined)
  }

  function reset(value: string) {
    update(value)
    input.current?.focus()
  }

  function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      setMetrics(parseServerTiming(source))
      setError(undefined)
    } catch (cause) {
      if (!(cause instanceof ServerTimingError)) throw cause
      setMetrics(undefined)
      setError(cause)
      input.current?.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <form onSubmit={analyze} className="space-y-4">
          <Field label={t('source')} htmlFor={sourceId}>
            <p id={hintId} className="text-xs text-muted-foreground">{t('hint')}</p>
            <Textarea id={sourceId} ref={input} value={source} onChange={event => update(event.target.value)}
              dir="ltr" spellCheck={false} autoComplete="off" autoCapitalize="off"
              aria-invalid={!!error} aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              className="h-32 field-sizing-fixed font-mono" />
          </Field>
          {error && <div id={errorId}><ErrorMessage>{t(`errors.${error.code}`, {
            line: number.format(error.line), column: number.format(error.column),
            metrics: number.format(serverTimingLimits.metrics), parameters: number.format(serverTimingLimits.parameters),
            characters: number.format(serverTimingLimits.characters),
          })}</ErrorMessage></div>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('analyze')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(serverTimingExample)}>{shared('example')}</Button>
            <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={shared('result')}>
        <p role="status" className="text-sm text-muted-foreground">
          {metrics ? t('summary', {
            metrics: number.format(metrics.length),
            timed: number.format(metrics.filter(metric => metric.durationMs !== null).length),
          }) : t('empty')}
        </p>
        {metrics && <TimingResults metrics={metrics} />}
      </Panel>
    </Workbench>
  )
}
