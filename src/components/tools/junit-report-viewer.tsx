import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  inspectJUnitReport, junitExample, junitLimits, junitStatuses, readJUnitXml,
  type JUnitCase, type JUnitFileError, type JUnitReport,
} from '@/lib/junit-report'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'junit-report-viewer'
const pageSize = 8
const filters = ['all', 'problems', ...junitStatuses] as const
const actionButtons = 'flex flex-wrap gap-2 [&_button]:h-auto [&_button]:min-h-10 [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:wrap-anywhere'

function excerpt(value: string, limit: number) {
  return value.length <= limit ? value : `${value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '')}…`
}

function CaseDiagnostics({ diagnostics }: { diagnostics: JUnitCase['diagnostics'] }) {
  const t = useTranslations('junitViewer')
  const preview = diagnostics.slice(0, 4)
  const truncated = preview.length < diagnostics.length || preview.some(diagnostic =>
    (diagnostic.type?.length ?? 0) > 240 || (diagnostic.message?.length ?? 0) > 1000 || (diagnostic.text?.length ?? 0) > 2000,
  )

  return (
    <details className="rounded-md border bg-background p-2">
      <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-ring">{t('details')}</summary>
      <ul className="mt-2 space-y-3">
        {preview.map(({ status, type, message, text }, index) => (
          <li key={index} className="space-y-1 wrap-anywhere">
            <p className="font-medium">{t(`statuses.${status}`)}{type && <> · <bdi>{excerpt(type, 240)}</bdi></>}</p>
            {message && <p dir="auto">{excerpt(message, 1000)}</p>}
            {text && <pre dir="auto" tabIndex={0} aria-label={t('diagnosticText')}
              className="max-h-48 overflow-auto rounded bg-muted/50 p-2 font-mono whitespace-pre-wrap wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring">
              {excerpt(text, 2000)}
            </pre>}
          </li>
        ))}
      </ul>
      {truncated && <p className="mt-2 text-xs text-muted-foreground">{t('truncated')}</p>}
    </details>
  )
}

function ResultCase({ entry, suite, duration }: { entry: JUnitCase; suite: string | null; duration: string | null }) {
  const t = useTranslations('junitViewer')
  const fields = { suite, className: entry.className, duration }

  return (
    <li className="space-y-2 rounded-md border bg-muted/20 p-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <h3 className="min-w-0 flex-[1_1_8rem] wrap-anywhere font-semibold">
          {entry.name ? <bdi>{excerpt(entry.name, 240)}</bdi> : t('unnamed')}
        </h3>
        <span className="max-w-full wrap-anywhere rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
          {t(`statuses.${entry.status}`)}
        </span>
      </div>
      {Object.values(fields).some(Boolean) && <dl className="space-y-1 text-xs">
        {Object.entries(fields).map(([field, value]) => value && (
          <div key={field} className="flex flex-wrap gap-x-2">
            <dt className="text-muted-foreground">{t(field)}</dt>
            <dd className="min-w-0 wrap-anywhere"><bdi>{excerpt(value, 240)}</bdi></dd>
          </div>
        ))}
      </dl>}
      {entry.diagnostics.length > 0 && <CaseDiagnostics diagnostics={entry.diagnostics} />}
    </li>
  )
}

function JUnitResults({ report }: { report: JUnitReport }) {
  const locale = useLocale()
  const t = useTranslations('junitViewer')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(locale)
  const seconds = new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', maximumSignificantDigits: 6 })
  const [filter, setFilter] = useState<typeof filters[number]>('all')
  const [page, setPage] = useState(0)
  const output = useMemo(() => `${JSON.stringify(report, null, 2)}\n`, [report])
  const cases = useMemo(() => report.cases.map((entry, index) => ({ entry, index })).filter(({ entry }) => (
    filter === 'all' || entry.status === filter || (filter === 'problems' && (entry.status === 'failed' || entry.status === 'error'))
  )), [report, filter])
  const start = page * pageSize
  const pages = Math.ceil(cases.length / pageSize)

  return (
    <>
      <dl className="grid grid-cols-2 gap-2 text-sm @min-[26rem]:grid-cols-4">
        {junitStatuses.map(status => (
          <div key={status} data-testid={`junit-count-${status}`} className="min-w-0 rounded-md border bg-muted/30 p-2">
            <dt className="wrap-anywhere text-muted-foreground">{t(`statuses.${status}`)}</dt>
            <dd className="font-semibold tabular-nums">{numbers.format(report.counts[status])}</dd>
          </div>
        ))}
      </dl>
      <Output value={output} filename="junit-report.json" mimeType="application/json;charset=utf-8"
        label={t('report')} copyError={t('copyError')} showPreview={false} actionsClassName={actionButtons} />
      {report.counts.total === 0 ? <p className="text-sm text-muted-foreground">{t('noRecords')}</p> : <>
        <Field label={t('filter')} htmlFor={`${id}-filter`}>
          <select id={`${id}-filter`} value={filter} onChange={event => {
            setFilter(event.currentTarget.value as typeof filters[number])
            setPage(0)
          }} className="block min-h-10 max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
            {filters.map(option => <option key={option} value={option}>
              {option === 'all' || option === 'problems' ? t(option) : t(`statuses.${option}`)}
            </option>)}
          </select>
        </Field>
        <p role="status" className="text-sm text-muted-foreground">
          {cases.length === 0 ? t('noMatches') : t('matched', { count: numbers.format(cases.length) })}
        </p>
        {pages > 1 && <nav aria-label={t('cases')} className={`${actionButtons} items-center`}>
          <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
          </span>
        </nav>}
        {cases.length > 0 && <ul aria-label={t('cases')} className="space-y-3 text-sm">
          {cases.slice(start, start + pageSize).map(({ entry, index }) => (
            <ResultCase key={index} entry={entry} suite={report.suites[entry.suiteIndex].name}
              duration={entry.durationSeconds === null ? null : seconds.format(entry.durationSeconds)} />
          ))}
        </ul>}
      </>}
    </>
  )
}

export default function JUnitReportViewer() {
  const t = useTranslations('junitViewer')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const openRef = useRef<HTMLButtonElement>(null)
  const request = useRef(0)
  const [source, setSource] = useState('')
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<JUnitFileError>()
  const [result, setResult] = useState<ReturnType<typeof inspectJUnitReport>>()
  const [analysisVersion, setAnalysisVersion] = useState(0)
  const report = result?.ok ? result.report : undefined
  const parseError = result?.ok === false ? result.error : undefined
  const issue = fileError ?? parseError
  const limits = { characters: numbers.format(junitLimits.characters), cases: numbers.format(junitLimits.cases) }

  useEffect(() => () => { request.current++ }, [])

  function update(value: string) {
    request.current++
    setSource(value)
    setReading(false)
    setFileError(undefined)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    sourceRef.current?.focus()
  }

  async function openFile(file: File) {
    const current = ++request.current
    setReading(true)
    setFileError(undefined)
    setResult(undefined)
    const imported = await readJUnitXml(file)
    if (current !== request.current) return
    setReading(false)
    if (imported.ok) {
      setSource(imported.source)
      sourceRef.current?.focus()
    } else {
      setFileError(imported.error)
      openRef.current?.focus()
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    setFileError(undefined)
    const next = inspectJUnitReport(source)
    setResult(next)
    setAnalysisVersion(version => version + 1)
    if (!next.ok) sourceRef.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 pr-6 sm:pr-8 md:pr-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <form onSubmit={submit} noValidate>
            {/* Keep the prerendered controls inactive until the localized app is ready. */}
            <fieldset disabled={import.meta.env.SSR} className="min-w-0 space-y-4">
              <Field label={t('source')} htmlFor={`${id}-source`}>
                <Textarea ref={sourceRef} id={`${id}-source`} value={source} dir="ltr" required spellCheck={false}
                  autoCapitalize="off" autoCorrect="off" autoComplete="off" aria-invalid={Boolean(parseError) || undefined}
                  aria-describedby={`${id}-hint${parseError ? ` ${id}-error` : ''}`}
                  onChange={event => update(event.currentTarget.value)}
                  className="h-44 scroll-mt-20 resize-y field-sizing-fixed font-mono sm:h-56" />
                <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
              </Field>
              <input ref={fileRef} type="file" hidden data-testid="junit-file" accept=".xml,application/xml,text/xml"
                onChange={event => {
                  const file = event.currentTarget.files?.[0]
                  event.currentTarget.value = ''
                  if (file) void openFile(file)
                }} />
              {issue && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${issue}`, limits)}</ErrorMessage></div>}
              <div className={actionButtons}>
                <Button type="submit" disabled={reading}>{t('analyze')}</Button>
                <Button type="button" variant="outline" ref={openRef} aria-describedby={fileError ? `${id}-error` : undefined}
                  onClick={() => fileRef.current?.click()}>{t('openFile')}</Button>
                <Button type="button" variant="outline" onClick={() => reset(junitExample)}>{shared('example')}</Button>
                <Button type="button" variant="ghost" onClick={() => reset('')}>{shared('clear')}</Button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <Panel title={shared('result')} className="@container max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {import.meta.env.SSR ? shared('loadingTool') : report
              ? t('summary', { count: numbers.format(report.counts.total) }) : t(reading ? 'reading' : 'waiting')}
          </p>
          {report && <JUnitResults key={analysisVersion} report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
