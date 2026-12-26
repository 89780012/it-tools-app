import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { generateMarkdownToc, headingLevels, markdownTocLimits, type HeadingLevel } from '@/lib/markdown-toc'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'markdown-toc-generator'
const sourceId = `${id}-source`
const firstId = `${id}-first`
const lastId = `${id}-last`
const levelSelect = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]'

export default function MarkdownTocGenerator() {
  const t = useTranslations('markdownToc')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const limits = { units: numbers.format(markdownTocLimits.source), headings: numbers.format(markdownTocLimits.headings) }
  const input = useRef<HTMLTextAreaElement>(null)
  const lastLevel = useRef<HTMLSelectElement>(null)
  const [source, setSource] = useState('')
  const [first, setFirst] = useState<HeadingLevel>(2)
  const [last, setLast] = useState<HeadingLevel>(4)
  const [result, setResult] = useState<ReturnType<typeof generateMarkdownToc>>()
  const report = result?.ok ? result : undefined
  const error = result?.ok === false ? t(`errors.${result.error}`, limits) : undefined
  const rangeError = result?.ok === false && result.error === 'levelRange'
  const sourceError = Boolean(error) && !rangeError

  function reset(withExample: boolean) {
    setSource(withExample ? t('exampleSource') : '')
    setFirst(2)
    setLast(4)
    setResult(undefined)
    input.current?.focus()
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = generateMarkdownToc(source, first, last)
    setResult(next)
    if (!next.ok) (next.error === 'levelRange' ? lastLevel : input).current?.focus()
  }

  const levelOptions = headingLevels.map(level => <option key={level} value={level}>H{level}</option>)

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={generate} className="space-y-4" noValidate>
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={input} value={source} dir="ltr" required spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                className="h-48 scroll-mt-24 field-sizing-fixed font-mono"
                aria-invalid={sourceError || undefined}
                aria-describedby={`${sourceId}-hint${sourceError ? ` ${id}-error` : ''}`}
                onChange={event => { setSource(event.currentTarget.value); setResult(undefined) }} />
              <p id={`${sourceId}-hint`} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            <div className="grid grid-cols-2 items-end gap-3">
              <Field label={t('first')} htmlFor={firstId}>
                <select id={firstId} value={first} className={levelSelect}
                  onChange={event => { setFirst(Number(event.currentTarget.value) as HeadingLevel); setResult(undefined) }}>
                  {levelOptions}
                </select>
              </Field>
              <Field label={t('last')} htmlFor={lastId}>
                <select id={lastId} ref={lastLevel} value={last} className={levelSelect}
                  aria-invalid={rangeError || undefined} aria-describedby={rangeError ? `${id}-error` : undefined}
                  onChange={event => { setLast(Number(event.currentTarget.value) as HeadingLevel); setResult(undefined) }}>
                  {levelOptions}
                </select>
              </Field>
            </div>
            {error && <div id={`${id}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(true)}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(false)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { count: numbers.format(report.entries) }) : t('waiting')}
          </p>
          {report && <Output label={t('output')} value={report.markdown} filename="table-of-contents.md"
            mimeType="text/markdown;charset=utf-8" fixedHeight textareaClassName="h-48 min-h-48" />}
        </Panel>
      </div>
    </Workbench>
  )
}
