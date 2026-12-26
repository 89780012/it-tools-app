import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  cssSelectorExample, htmlLimit, matchDetailLimit, selectorLimit, testCssSelector, type SelectorReport,
} from '@/lib/css-selector-tester'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'css-selector-tester'
const htmlId = `${id}-html`
const selectorId = `${id}-selector`
const initialInput = { html: '', selector: '' }
const pageSize = 10

function MatchReport({ report, number }: { report: SelectorReport; number: Intl.NumberFormat }) {
  const t = useTranslations('cssSelectorTester')
  const nav = useTranslations('catalogNavigation')
  const [page, setPage] = useState(1)
  const first = (page - 1) * pageSize
  const pages = Math.ceil(report.matches.length / pageSize)

  return (
    <>
      {report.matchCount > report.matches.length && (
        <p className="text-sm text-muted-foreground">{t('truncated', { limit: number.format(matchDetailLimit) })}</p>
      )}
      {pages > 0 && (
        <ol start={first + 1} aria-label={t('matches')} className="list-decimal space-y-2 ps-6 text-sm marker:text-muted-foreground">
          {report.matches.slice(first, first + pageSize).map((match, index) => (
            <li key={first + index} className="rounded-md border bg-muted/30 px-3 py-2">
              <code dir="ltr" className="block wrap-anywhere text-start text-xs">
                {`<${match.tag}>`}
                {match.id !== null && ` id=${JSON.stringify(match.id)}`}
                {match.classes !== null && ` class=${JSON.stringify(match.classes)}`}
              </code>
              {match.text && <p dir="auto" className="mt-1 whitespace-pre-wrap wrap-anywhere text-muted-foreground">{match.text}</p>}
            </li>
          ))}
        </ol>
      )}
      {pages > 1 && (
        <div role="group" aria-label={t('matches')} className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>{nav('previous')}</Button>
          <span role="status" className="text-sm text-muted-foreground">{nav('page', { page: number.format(page), pages: number.format(pages) })}</span>
          <Button type="button" variant="outline" size="sm" disabled={page === pages} onClick={() => setPage(page + 1)}>{nav('next')}</Button>
        </div>
      )}
      <Output label={t('report')} value={JSON.stringify(report, null, 2)} filename="css-selector-matches.json"
        mimeType="application/json" fixedHeight textareaClassName="h-40 min-h-40" />
    </>
  )
}

export default function CssSelectorTester() {
  const t = useTranslations('cssSelectorTester')
  const w = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(initialInput)
  const [result, setResult] = useState<ReturnType<typeof testCssSelector>>()
  const html = useRef<HTMLTextAreaElement>(null)
  const selector = useRef<HTMLTextAreaElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const limits = { htmlLimit: number.format(htmlLimit), selectorLimit: number.format(selectorLimit) }

  function update(next: typeof input) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: typeof input) {
    update(next)
    html.current?.focus()
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = testCssSelector(input.html, input.selector)
    setResult(next)
    if (!next.ok) (next.field === 'html' ? html : selector).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form noValidate onSubmit={run} className="space-y-4">
            <Field label={t('html')} htmlFor={htmlId}>
              <Textarea id={htmlId} ref={html} dir="ltr" required spellCheck={false} autoCapitalize="off" wrap="off"
                value={input.html} className="h-44 field-sizing-fixed font-mono"
                aria-invalid={error?.field === 'html' || undefined}
                aria-describedby={`${htmlId}-hint${error?.field === 'html' ? ` ${htmlId}-error` : ''}`}
                onChange={event => update({ ...input, html: event.currentTarget.value })} />
              <p id={`${htmlId}-hint`} className="text-sm text-muted-foreground">{t('htmlHint', limits)}</p>
              {error?.field === 'html' && <div id={`${htmlId}-error`}><ErrorMessage>{t(`errors.${error.code}`, limits)}</ErrorMessage></div>}
            </Field>
            <Field label={t('selector')} htmlFor={selectorId}>
              <Textarea id={selectorId} ref={selector} dir="ltr" required spellCheck={false} autoCapitalize="off"
                className="h-20 field-sizing-fixed font-mono" value={input.selector}
                aria-invalid={error?.field === 'selector' || undefined}
                aria-describedby={`${selectorId}-hint${error?.field === 'selector' ? ` ${selectorId}-error` : ''}`}
                onChange={event => update({ ...input, selector: event.currentTarget.value })} />
              <p id={`${selectorId}-hint`} className="text-sm text-muted-foreground">{t('selectorHint', limits)}</p>
              {error?.field === 'selector' && <div id={`${selectorId}-error`}><ErrorMessage>{t(`errors.${error.code}`, limits)}</ErrorMessage></div>}
            </Field>
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-12">
              <Button type="submit">{t('test')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(cssSelectorExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(initialInput)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground max-sm:pr-10">
            {report ? t('summary', { count: number.format(report.matchCount) }) : t('waiting')}
          </p>
          {report && <MatchReport report={report} number={number} />}
        </Panel>
      </div>
    </Workbench>
  )
}
