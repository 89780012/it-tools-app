import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  extractMarkdownLinks, markdownLinkEntryLimit, markdownLinkExample, markdownLinkInputLimit,
  markdownLinkReportLimit, type MarkdownLinkReport,
} from '@/lib/markdown-link-extractor'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'markdown-link-extractor'
const sourceId = `${id}-source`
const pageSize = 8
const jsonPreviewLimit = 100_000

function shorten(text: string) {
  return text.length <= 240 ? text : `${text.slice(0, 240).replace(/[\uD800-\uDBFF]$/, '')}…`
}

function LinkReport({ report, numbers }: { report: MarkdownLinkReport; numbers: Intl.NumberFormat }) {
  const t = useTranslations('markdownLinks')
  const nav = useTranslations('catalogNavigation')
  const [page, setPage] = useState(1)
  const pages = Math.ceil(report.entries.length / pageSize)
  const first = (page - 1) * pageSize
  const json = useMemo(() => JSON.stringify(report, null, 2), [report])

  return (
    <>
      {pages > 0 && (
        <ol start={first + 1} aria-label={t('entries')} className="list-decimal space-y-2 ps-7 text-sm marker:text-muted-foreground">
          {report.entries.slice(first, first + pageSize).map(({ kind, label, destination }, index) => (
            <li key={first + index} className="rounded-md border bg-muted/30 p-2.5">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-medium">{t(kind)}</span>
                {label && label !== destination && (
                  <bdi className="min-w-0 whitespace-pre-wrap wrap-anywhere text-muted-foreground">{shorten(label)}</bdi>
                )}
              </p>
              <code dir="ltr" className="mt-1 block whitespace-pre-wrap wrap-anywhere text-start text-xs">
                {destination ? shorten(destination) : '""'}
              </code>
            </li>
          ))}
        </ol>
      )}
      {pages > 1 && (
        <div role="group" aria-label={t('entries')} className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>{nav('previous')}</Button>
          <span role="status" className="text-sm text-muted-foreground">{nav('page', { page: numbers.format(page), pages: numbers.format(pages) })}</span>
          <Button type="button" variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)}>{nav('next')}</Button>
        </div>
      )}
      <Output label={t('report')} value={json} filename="markdown-links.json" mimeType="application/json"
        showPreview={json.length <= jsonPreviewLimit} fixedHeight textareaClassName="h-40 min-h-40" />
    </>
  )
}

type Extraction = ReturnType<typeof extractMarkdownLinks>

export function MarkdownLinkExtractor() {
  const t = useTranslations('markdownLinks')
  const w = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const limits = {
    chars: numbers.format(markdownLinkInputLimit),
    entries: numbers.format(markdownLinkEntryLimit),
    reportChars: numbers.format(markdownLinkReportLimit),
  }
  const [source, setSource] = useState('')
  const [result, setResult] = useState<Extraction>()
  const input = useRef<HTMLTextAreaElement>(null)
  const error = result?.ok === false ? t(`errors.${result.error}`, limits) : undefined
  const report = result?.ok ? result.report : undefined

  function update(text: string) {
    setSource(text)
    setResult(undefined)
  }

  function fill(text: string) {
    update(text)
    input.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const extraction = extractMarkdownLinks(source)
    setResult(extraction)
    if (!extraction.ok) {
      input.current?.focus({ preventScroll: true })
      input.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={input} dir="ltr" spellCheck={false} autoComplete="off" value={source}
                className="h-52 scroll-mt-20 field-sizing-fixed font-mono"
                aria-required="true" aria-invalid={!!error} aria-describedby={`${sourceId}-hint${error ? ` ${sourceId}-error` : ''}`}
                onChange={event => update(event.target.value)} />
              <p id={`${sourceId}-hint`} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            {error && <div id={`${sourceId}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('extract')}</Button>
              <Button type="button" variant="outline" onClick={() => fill(markdownLinkExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => fill('')}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { links: numbers.format(report.links), images: numbers.format(report.images) }) : t('waiting')}
          </p>
          {report && <LinkReport report={report} numbers={numbers} />}
        </Panel>
      </div>
    </Workbench>
  )
}
