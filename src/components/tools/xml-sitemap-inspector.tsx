import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { inspectSitemap, sitemapEntryLimit, sitemapExample, sitemapTextLimit } from '@/lib/xml-sitemap-inspector'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'xml-sitemap-inspector'
const pageSize = 25
type Inspection = ReturnType<typeof inspectSitemap>
type Report = Extract<Inspection, { ok: true }>['report']

function preview(value: string) {
  return value.length > 256 ? `${value.slice(0, 256)}…` : value
}

function SitemapResult({ report }: { report: Report }) {
  const t = useTranslations('xmlSitemap')
  const locale = useLocale()
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [page, setPage] = useState(1)
  const json = useMemo(() => JSON.stringify(report, null, 2), [report])
  const format = new Intl.NumberFormat(locale)
  const issues = report.total - report.counts.valid
  const rows = issuesOnly ? report.entries.filter(entry => entry.status !== 'valid') : report.entries
  const pageCount = Math.ceil(rows.length / pageSize)
  const offset = (page - 1) * pageSize

  return (
    <>
      <p role="status" className="text-sm font-medium">
        <bdi dir="ltr" className="font-mono">{report.kind}</bdi>{' · '}
        {t('summary', { total: format.format(report.total), issues: format.format(issues) })}
      </p>
      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={issuesOnly}
          onChange={event => { setIssuesOnly(event.target.checked); setPage(1) }} />
        {t('issuesOnly')}
      </label>
      {rows.length ? (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-md border">
            <table className="w-full table-fixed text-start text-sm">
              <caption className="sr-only">{t('entries')}</caption>
              <thead className="bg-muted/50">
                <tr>
                  <th scope="col" className="w-12 p-2 text-start">#</th>
                  <th scope="col" className="p-2 text-start">loc</th>
                  <th scope="col" className="w-[32%] wrap-anywhere p-2 text-start">{t('status')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(offset, offset + pageSize).map(entry => (
                  <tr key={entry.index} className="border-t align-top">
                    <th scope="row" className="wrap-anywhere p-2 text-start font-normal tabular-nums">{format.format(entry.index)}</th>
                    <td className="space-y-1 p-2">
                      <p dir="ltr" className="line-clamp-3 wrap-anywhere font-mono text-xs">{entry.location ? preview(entry.location) : '—'}</p>
                      {entry.lastModified && (
                        <p className="line-clamp-2 wrap-anywhere text-xs text-muted-foreground">
                          {t('lastModified')}{' '}<bdi dir="auto">{preview(entry.lastModified)}</bdi>
                        </p>
                      )}
                    </td>
                    <td className="wrap-anywhere p-2" data-entry-status={entry.status}>{t(`statuses.${entry.status}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('previous')}</Button>
              <span role="status" className="text-sm">{t('page', { current: format.format(page), total: format.format(pageCount) })}</span>
              <Button type="button" variant="outline" size="sm" disabled={page === pageCount} onClick={() => setPage(page + 1)}>{t('next')}</Button>
            </div>
          )}
        </div>
      ) : <p role="status" className="text-sm text-muted-foreground">{t('noIssues')}</p>}
      <Output label={t('report')} filename="sitemap-report.json" mimeType="application/json" value={json} fixedHeight />
    </>
  )
}

export function XmlSitemapInspector() {
  const t = useTranslations('xmlSitemap')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale())
  const limits = { chars: format.format(sitemapTextLimit), entries: format.format(sitemapEntryLimit) }
  const [source, setSource] = useState('')
  const [result, setResult] = useState<Inspection>()
  const input = useRef<HTMLTextAreaElement>(null)
  const error = result?.ok === false ? t(`errors.${result.error}`, limits) : undefined

  function update(value: string, focus = false) {
    setSource(value)
    setResult(undefined)
    if (focus) input.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const inspection = inspectSitemap(source)
    setResult(inspection)
    if (!inspection.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor="sitemap-source">
              <Textarea ref={input} id="sitemap-source" dir="ltr" spellCheck={false} autoComplete="off" value={source}
                className="h-56 field-sizing-fixed font-mono" aria-invalid={!!error}
                aria-describedby={error ? 'sitemap-hint sitemap-error' : 'sitemap-hint'}
                onChange={event => update(event.target.value)} />
              <p id="sitemap-hint" className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            {error && <div id="sitemap-error"><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('inspect')}</Button>
              <Button type="button" variant="outline" onClick={() => update(sitemapExample, true)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => update('', true)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          {result?.ok ? <SitemapResult report={result.report} /> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </Panel>
      </div>
    </Workbench>
  )
}
