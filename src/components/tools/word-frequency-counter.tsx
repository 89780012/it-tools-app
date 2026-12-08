import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { countWordFrequencies, wordFrequencyInputLimit, wordFrequencyPreviewLimit } from '@/lib/word-frequency-counter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'word-frequency-counter'
const fieldId = id + '-text'
const hintId = id + '-hint'
const errorId = id + '-error'

export default function WordFrequencyCounter() {
  const t = useTranslations('wordFrequency')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof countWordFrequencies>>()
  const error = result?.ok === false ? result.error : undefined
  const report = result?.ok ? result.report : undefined
  const preview = report?.words.slice(0, wordFrequencyPreviewLimit)
  const json = report ? JSON.stringify(report, null, 2) : ''
  const limit = number.format(wordFrequencyInputLimit)
  const summary = report && t('summary', { total: number.format(report.total), unique: number.format(report.unique) })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = countWordFrequencies(text, locale, matchCase)
    setResult(next)
    if (!next.ok && next.error !== 'unsupported') textarea.current?.focus()
  }

  function loadExample() {
    const example = t('example')
    setText(example)
    setResult(countWordFrequencies(example, locale, matchCase))
    textarea.current?.focus()
  }

  function clear() {
    setText('')
    setMatchCase(false)
    setResult(undefined)
    textarea.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('text')} htmlFor={fieldId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint', { limit })}</p>
              <Textarea id={fieldId} ref={textarea} dir="auto" required
                className="h-52 field-sizing-fixed"
                value={text}
                aria-invalid={error && error !== 'unsupported' ? true : undefined}
                aria-describedby={error ? hintId + ' ' + errorId : hintId}
                onChange={event => {
                  setText(event.currentTarget.value)
                  setResult(undefined)
                }} />
              {error && (
                <div id={errorId}>
                  <ErrorMessage>{t('errors.' + error, { limit })}</ErrorMessage>
                </div>
              )}
            </Field>
            <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={matchCase}
                onChange={event => {
                  setMatchCase(event.currentTarget.checked)
                  setResult(undefined)
                }} />
              {t('matchCase')}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('count')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">{summary ?? t('empty')}</p>
          {report && preview && (
            <>
              <table className="w-full table-fixed text-sm">
                <caption className="mb-1 text-start font-medium">{t('preview', { count: number.format(preview.length) })}</caption>
                <thead>
                  <tr className="border-b text-start">
                    <th scope="col" className="w-3/5 py-2 pe-2 text-start wrap-anywhere">{t('word')}</th>
                    <th scope="col" className="py-2 text-end wrap-anywhere">{t('occurrences')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map(({ word, count }) => (
                    <tr key={word} className="border-b">
                      <td className="py-2 pe-2 wrap-anywhere"><bdi>{word}</bdi></td>
                      <td className="py-2 text-end tabular-nums">{number.format(count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Output key={json} value={json} label={t('output')}
                filename="word-frequency.json" mimeType="application/json;charset=utf-8"
                fixedHeight textareaClassName="h-36 min-h-36" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
