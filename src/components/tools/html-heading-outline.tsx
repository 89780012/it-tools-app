import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  headingOutlineExample, headingOutlineLimits, inspectHeadingOutline, type HeadingOutline,
} from '@/lib/html-heading-outline'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'html-heading-outline'
const pageSize = 15
const buttons = 'flex flex-wrap gap-2 [&_button]:h-auto [&_button]:min-h-9 [&_button]:whitespace-normal'

function excerpt(value: string, limit: number) {
  return value.length <= limit ? value : `${value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '')}…`
}

function OutlineResults({ report }: { report: HeadingOutline }) {
  const t = useTranslations('headingOutline')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(useLocale())
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [page, setPage] = useState(0)
  const headings = report.headings.map((heading, index) => ({ ...heading, index }))
    .filter(heading => !flaggedOnly || heading.issues.length > 0)
  const pages = Math.ceil(headings.length / pageSize)

  return (
    <>
      <Output value={`${JSON.stringify(report, null, 2)}\n`} filename="html-heading-outline.json" mimeType="application/json;charset=utf-8"
        label={t('report')} copyError={t('copyError')} showPreview={false} actionsClassName={buttons} />
      {report.counts.total > 0 && (
        <label className="flex w-fit items-center gap-2 py-1.5 text-sm">
          <input type="checkbox" checked={flaggedOnly} className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring"
            onChange={event => { setFlaggedOnly(event.currentTarget.checked); setPage(0) }} />
          {t('flaggedOnly')}
        </label>
      )}
      {headings.length === 0 && <p role="status" className="text-sm text-muted-foreground">{t(flaggedOnly ? 'noFlags' : 'noHeadings')}</p>}
      {pages > 1 && (
        <nav aria-label={t('outline')} className={`${buttons} items-center`}>
          <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
          </span>
        </nav>
      )}
      {headings.length > 0 && (
        <ol role="list" aria-label={t('outline')} className="space-y-2 text-sm">
          {headings.slice(page * pageSize, (page + 1) * pageSize).map(heading => (
            <li key={heading.index} value={heading.index + 1} style={{ marginInlineStart: (heading.level - 1) * 6 }}
              className="min-w-0 space-y-1 rounded-md border bg-muted/20 p-2 wrap-anywhere">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{numbers.format(heading.index + 1)}.</span>
                <bdi dir="ltr" className="rounded bg-muted px-1.5 font-mono font-semibold">H{heading.level}</bdi>
                {heading.text ? <bdi className="min-w-0 font-medium">{excerpt(heading.text, 180)}</bdi> : <span className="text-muted-foreground">{t('emptyLabel')}</span>}
                {heading.id && <bdi className="min-w-0 font-mono text-xs text-muted-foreground" dir="ltr">#{excerpt(heading.id, 80)}</bdi>}
              </p>
              {heading.issues.map(issue => (
                <p key={issue.code} className="text-xs font-medium text-destructive">
                  {t(`issues.${issue.code}`, issue.code === 'skippedLevel' ? { from: `H${issue.previousLevel}`, to: `H${heading.level}` } : undefined)}
                </p>
              ))}
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

export default function HtmlHeadingOutline() {
  const t = useTranslations('headingOutline')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof inspectHeadingOutline>>()
  const report = result?.ok ? result.report : undefined
  const error = result?.ok === false ? result.error : undefined
  const limits = { characters: numbers.format(headingOutlineLimits.characters), headings: numbers.format(headingOutlineLimits.headings) }

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function load(value: string) {
    update(value)
    input.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = inspectHeadingOutline(source)
    setResult(next)
    if (!next.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 pr-6 sm:pr-8 md:pr-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <form onSubmit={submit} noValidate>
            <fieldset disabled={import.meta.env.SSR} className="min-w-0 space-y-3">
              <Field label={t('source')} htmlFor={`${id}-source`}>
                <Textarea ref={input} id={`${id}-source`} required dir="ltr" value={source} spellCheck={false}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" onChange={event => update(event.currentTarget.value)}
                  aria-invalid={Boolean(error) || undefined} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
                  className="h-40 scroll-mt-20 resize-y field-sizing-fixed font-mono sm:h-56" />
                <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
              </Field>
              {error && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${error}`, limits)}</ErrorMessage></div>}
              <div className={buttons}>
                <Button type="submit">{t('analyze')}</Button>
                <Button type="button" variant="outline" onClick={() => load(headingOutlineExample)}>{shared('example')}</Button>
                <Button type="button" variant="ghost" onClick={() => load('')}>{shared('clear')}</Button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:gap-3 max-sm:py-4 max-sm:*:px-3">
          <p role="status" className="text-sm font-medium">{import.meta.env.SSR ? shared('loadingTool') : report ? t('summary', {
            total: numbers.format(report.counts.total),
            h1: numbers.format(report.counts.h1),
            flagged: numbers.format(report.counts.flagged),
          }) : t('waiting')}</p>
          {report && <OutlineResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
