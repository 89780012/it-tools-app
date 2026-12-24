import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { accessLogExample, accessLogLimits, AccessLogError, analyzeAccessLog, type AccessLogReport } from '@/lib/http-access-log-analyzer'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'http-access-log-analyzer'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const pathPreviewCount = 10

function LogResults({ report }: { report: AccessLogReport }) {
  const t = useTranslations('httpAccessLogAnalyzer')
  const number = new Intl.NumberFormat(useLocale())
  const clientErrors = report.statusCodes.reduce((total, row) => row.status >= 400 && row.status < 500 ? total + row.count : total, 0)
  const serverErrors = report.statusCodes.reduce((total, row) => row.status >= 500 ? total + row.count : total, 0)
  const stats = [
    { label: t('clientErrors'), value: number.format(clientErrors) },
    { label: t('serverErrors'), value: number.format(serverErrors) },
    { label: t('knownBytes'), value: number.format(BigInt(report.responseBytes)) },
    { label: t('missingBytes'), value: number.format(report.entriesWithoutByteCount) },
  ]

  return (
    <>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map(({ label, value }) => (
          <div key={label} className="min-w-0 rounded-md border p-2.5 sm:p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 wrap-anywhere font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{t('first')}</dt>
          <dd><time dateTime={report.firstTimestamp} dir="ltr" className="inline-block wrap-anywhere font-mono">{report.firstTimestamp}</time></dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('last')}</dt>
          <dd><time dateTime={report.lastTimestamp} dir="ltr" className="inline-block wrap-anywhere font-mono">{report.lastTimestamp}</time></dd>
        </div>
      </dl>
      <details className="rounded-md border px-3 py-2">
        <summary className="w-fit max-w-full cursor-pointer rounded-sm text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
          {t('statusCodes')}
        </summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          {report.statusCodes.map(({ status, count }) => (
            <div key={status} className="flex justify-between gap-2 rounded-sm bg-muted px-2 py-1 tabular-nums">
              <dt dir="ltr">{status}</dt>
              <dd>{number.format(count)}</dd>
            </div>
          ))}
        </dl>
      </details>
      <div className="space-y-2">
        <h3 className="text-sm font-medium">{t('topPaths')}</h3>
        <p className="text-xs text-muted-foreground">{t('pathSummary', {
          paths: number.format(report.paths.length), missing: number.format(report.entriesWithoutPath),
        })}</p>
        {report.paths.length ? (
          <table aria-label={t('topPaths')} className="w-full table-fixed divide-y rounded-md border text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th scope="col" className="px-2 py-1.5 text-start font-medium">{t('path')}</th>
                <th scope="col" className="w-[max(28%,5.5rem)] px-2 py-1.5 text-end wrap-anywhere font-medium">{t('count')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {report.paths.slice(0, pathPreviewCount).map(({ path, count }) => (
                <tr key={path}>
                  <td className="px-2 py-1.5 wrap-anywhere"><bdi dir="ltr" className="font-mono">{
                    path.length > 160 ? `${path.slice(0, 159).replace(/[\uD800-\uDBFF]$/, '')}…` : path
                  }</bdi></td>
                  <td className="px-2 py-1.5 text-end tabular-nums">{number.format(count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-muted-foreground">{t('noPaths')}</p>}
        {report.paths.length > pathPreviewCount && <p className="text-xs text-muted-foreground">{
          t('preview', { limit: number.format(pathPreviewCount) })
        }</p>}
      </div>
      <Output value={JSON.stringify(report, null, 2)} label={t('export')} filename="http-access-log.json"
        mimeType="application/json" showPreview={false} />
    </>
  )
}

export default function HttpAccessLogAnalyzer() {
  const t = useTranslations('httpAccessLogAnalyzer')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [report, setReport] = useState<AccessLogReport>()
  const [error, setError] = useState<AccessLogError>()

  function update(value: string) {
    setSource(value)
    setError(undefined)
    setReport(undefined)
  }

  function reset(value: string) {
    update(value)
    input.current?.focus()
  }

  function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      setReport(analyzeAccessLog(source))
      setError(undefined)
    } catch (cause) {
      if (!(cause instanceof AccessLogError)) throw cause
      setReport(undefined)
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
              dir="ltr" wrap="off" spellCheck={false} autoComplete="off" autoCapitalize="off"
              aria-invalid={!!error} aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              className="h-44 field-sizing-fixed font-mono" />
          </Field>
          {error && <div id={errorId}><ErrorMessage>{t(`errors.${error.code}`, {
            line: number.format(error.line), characters: number.format(accessLogLimits.characters),
            entries: number.format(accessLogLimits.entries),
          })}</ErrorMessage></div>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('analyze')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(accessLogExample)}>{shared('example')}</Button>
            <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={shared('result')}>
        <p role="status" className="text-sm text-muted-foreground">{
          report ? t('summary', { entries: number.format(report.entries) }) : t('empty')
        }</p>
        {report && <LogResults report={report} />}
      </Panel>
    </Workbench>
  )
}
