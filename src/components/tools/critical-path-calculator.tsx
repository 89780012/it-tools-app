import { useRef, useState, type FormEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateSchedule, scheduleExample, scheduleLimits, type ScheduleReport } from '@/lib/critical-path-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'critical-path-calculator'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const actions = 'flex flex-wrap items-center gap-2 max-sm:pr-12'
const pageSize = 6
const timingFields = ['duration', 'earliestStart', 'earliestFinish', 'latestStart', 'latestFinish', 'totalFloat'] as const

function ScheduleResults({ report, numbers }: { report: ScheduleReport; numbers: Intl.NumberFormat }) {
  const t = useTranslations('criticalPathCalculator')
  const navigation = useTranslations('catalogNavigation')
  const [page, setPage] = useState(0)
  const start = page * pageSize
  const pages = Math.ceil(report.tasks.length / pageSize)

  return (
    <Panel title={t('taskTimings')} className="max-sm:*:px-3">
      {pages > 1 && (
        <div className={actions}>
          <Button variant="outline" size="sm" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button variant="outline" size="sm" type="button" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
          </p>
        </div>
      )}
      <ul aria-label={t('taskTimings')} className="space-y-3">
        {report.tasks.slice(start, start + pageSize).map(task => (
          <li key={task.name} className="space-y-2 rounded-md border p-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="min-w-0 wrap-anywhere font-medium"><bdi>{task.name}</bdi></h3>
              {task.critical && <span className="rounded-sm bg-muted px-2 py-0.5 text-sm font-medium">{t('critical')}</span>}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t pt-2 text-sm sm:grid-cols-3 xl:grid-cols-6">
              {timingFields.map(field => (
                <div key={field} className="min-w-0 wrap-anywhere">
                  <dt className="text-muted-foreground">{t(field)}</dt>
                  <dd className="font-medium tabular-nums"><bdi>{numbers.format(task[field])}</bdi></dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

export default function CriticalPathCalculator() {
  const t = useTranslations('criticalPathCalculator')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 2 })
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof calculateSchedule>>()
  const report = result?.ok ? result.report : undefined
  const error = result?.ok === false ? result.error : undefined
  const limits = Object.fromEntries(Object.entries(scheduleLimits).map(([key, value]) => [key, numbers.format(value)]))

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    sourceRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateSchedule(source)
    setResult(next)
    if (!next.ok) sourceRef.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={sourceRef} value={source} required dir="ltr" spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                aria-invalid={Boolean(error) || undefined} aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                onChange={event => update(event.currentTarget.value)}
                className="h-48 scroll-mt-24 resize-y field-sizing-fixed font-mono" />
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            {error && <div id={errorId}>
              <ErrorMessage>
                {t(`errors.${error.code}`, { ...limits, ...('line' in error && { line: numbers.format(error.line) }) })}
                {'detail' in error && <> <bdi className="wrap-anywhere font-mono">{error.detail}</bdi></>}
              </ErrorMessage>
            </div>}
            <div className={actions}>
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(scheduleExample)}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { time: numbers.format(report.duration), count: numbers.format(report.tasks.filter(task => task.critical).length) }) : t('waiting')}
          </p>
          {report && <>
            <h2 className="font-medium">{t('path')}</h2>
            <ol aria-label={t('path')} className="flex flex-wrap items-center gap-2 text-sm">
              {report.criticalPath.map((name, index) => (
                <li key={name} className="flex min-w-0 max-w-full items-center gap-2">
                  {index > 0 && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />}
                  <bdi className="min-w-0 wrap-anywhere rounded-md border bg-muted/30 px-2 py-1">{name}</bdi>
                </li>
              ))}
            </ol>
            <Output value={JSON.stringify(report, null, 2)} filename="critical-path.json" mimeType="application/json;charset=utf-8"
              label={t('report')} showPreview={false} copyError={t('copyError')} actionsClassName={actions} />
          </>}
        </Panel>
      </div>
      {report && <ScheduleResults report={report} numbers={numbers} />}
    </Workbench>
  )
}
