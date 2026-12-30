import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { feedExample, feedLimits, inspectFeed, type FeedReport } from '@/lib/feed-inspector'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'feed-inspector'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const pageSize = 8
const entryFields = ['link', 'id', 'published', 'updated'] as const
const countFields = ['missingTitles', 'missingLinks', 'duplicateIds'] as const
const actions = 'flex flex-wrap gap-2 max-sm:pr-10'

function FeedResults({ report }: { report: FeedReport }) {
  const t = useTranslations('feedInspector')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(0)
  const first = page * pageSize
  const pages = Math.ceil(report.entries.length / pageSize)

  return (
    <>
      <h2 className="wrap-anywhere text-lg font-semibold" dir={report.title ? 'auto' : undefined}>
        {report.title ?? t('untitledFeed')}
      </h2>
      {report.link && (
        <p className="wrap-anywhere text-sm text-muted-foreground">
          {t('feedLink')} <bdi dir="ltr" className="font-mono">{report.link}</bdi>
        </p>
      )}
      <dl className="grid grid-cols-3 gap-2 text-sm">
        {countFields.map(field => (
          <div key={field} className="min-w-0 rounded-md border bg-muted/30 p-2">
            <dt className="wrap-anywhere text-muted-foreground">{t(field)}</dt>
            <dd className="font-semibold tabular-nums">{numbers.format(report.counts[field])}</dd>
          </div>
        ))}
      </dl>
      <Output value={JSON.stringify(report, null, 2)} filename="feed-report.json" mimeType="application/json;charset=utf-8"
        label={t('report')} showPreview={false} copyError={t('copyError')} actionsClassName={actions} />
      {pages > 1 && (
        <div className={`${actions} items-center`}>
          <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
          </p>
        </div>
      )}
      {report.entries.length > 0 && (
        <ol aria-label={t('entries')} start={first + 1} className="list-decimal space-y-3 ps-6 text-sm">
          {report.entries.slice(first, first + pageSize).map((entry, index) => (
            <li key={first + index} className="space-y-2 rounded-md border bg-muted/20 p-3">
              <h3 className="wrap-anywhere font-semibold" dir={entry.title ? 'auto' : undefined}>
                {entry.title ?? t('untitledEntry')}
              </h3>
              {entry.duplicateId && <p className="font-medium text-destructive">{t('duplicateId')}</p>}
              {entryFields.some(field => entry[field]) && (
                <dl className="space-y-1">
                  {entryFields.map(field => entry[field] && (
                    <div key={field} className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{t(field)}</dt>
                      <dd className="min-w-0 wrap-anywhere font-mono"><bdi dir="ltr">{entry[field]}</bdi></dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export default function FeedInspector() {
  const t = useTranslations('feedInspector')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof inspectFeed>>()
  const report = result?.ok ? result.report : undefined
  const issue = result?.ok === false ? result.error : undefined
  const limits = { characters: numbers.format(feedLimits.characters), entries: numbers.format(feedLimits.entries) }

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
    const next = inspectFeed(source)
    setResult(next)
    if (!next.ok) sourceRef.current?.focus()
  }

  const format = report?.format === 'rss' ? 'RSS 2.0' : 'Atom 1.0'

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={sourceRef} value={source} required dir="ltr" spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                aria-invalid={Boolean(issue) || undefined} aria-describedby={issue ? `${hintId} ${errorId}` : hintId}
                onChange={event => update(event.currentTarget.value)}
                className="h-64 scroll-mt-24 resize-y field-sizing-fixed font-mono" />
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            {issue && <div id={errorId}><ErrorMessage>{t(`errors.${issue}`, limits)}</ErrorMessage></div>}
            <div className={actions}>
              <Button type="submit">{t('inspect')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(feedExample)}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { format, count: numbers.format(report.counts.entries) }) : t('waiting')}
          </p>
          {report && <FeedResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
