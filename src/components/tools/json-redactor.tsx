import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { redactJson, redactionExample, redactionLimits, redactionMarker, type RedactionMode } from '@/lib/json-redactor'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'json-redactor'
const actions = 'flex flex-wrap gap-2 max-sm:pr-12'

export default function JsonRedactor() {
  const t = useTranslations('jsonRedactor')
  const w = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const limits = Object.fromEntries(Object.entries(redactionLimits).map(([key, value]) => [key, numbers.format(value)]))
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const rulesRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [rules, setRules] = useState('')
  const [mode, setMode] = useState<RedactionMode>('mask')
  const [result, setResult] = useState<ReturnType<typeof redactJson>>()
  const report = result?.ok ? result : undefined
  const error = result?.ok === false ? result.error : undefined
  const missing = report?.matches.filter(({ count }) => count === 0).length ?? 0

  function reset(example: { source: string; rules: string }) {
    setSource(example.source)
    setRules(example.rules)
    setMode('mask')
    setResult(undefined)
    sourceRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = redactJson(source, rules, mode)
    setResult(next)
    if (!next.ok) (next.error.field === 'source' ? sourceRef : rulesRef).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('source')} htmlFor={`${id}-source`}>
              <Textarea id={`${id}-source`} ref={sourceRef} value={source} required dir="ltr" spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                aria-invalid={error?.field === 'source' || undefined}
                aria-describedby={`${id}-source-hint${error?.field === 'source' ? ` ${id}-error` : ''}`}
                onChange={event => { setSource(event.currentTarget.value); setResult(undefined) }}
                className="h-48 scroll-mt-24 resize-y field-sizing-fixed font-mono" />
              <p id={`${id}-source-hint`} className="text-sm text-muted-foreground">{t('sourceHint', limits)}</p>
            </Field>
            <Field label={t('rules')} htmlFor={`${id}-rules`}>
              <Textarea id={`${id}-rules`} ref={rulesRef} value={rules} required dir="ltr" spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                aria-invalid={error?.field === 'rules' || undefined}
                aria-describedby={`${id}-rules-hint${error?.field === 'rules' ? ` ${id}-error` : ''}`}
                onChange={event => { setRules(event.currentTarget.value); setResult(undefined) }}
                className="h-20 scroll-mt-24 resize-y field-sizing-fixed font-mono" />
              <p id={`${id}-rules-hint`} className="text-sm text-muted-foreground">{t('rulesHint', { ...limits, example: redactionExample.rules })}</p>
            </Field>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium max-sm:pr-12">{t('mode')}</legend>
              <div className={actions}>
                {(['mask', 'remove'] as const).map(option => (
                  <label key={option} className="flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm">
                    <input type="radio" name={`${id}-mode`} value={option} checked={mode === option}
                      onChange={() => { setMode(option); setResult(undefined) }} className="accent-primary" />
                    {t(option, { marker: redactionMarker })}
                  </label>
                ))}
              </div>
            </fieldset>
            {error && (
              <div id={`${id}-error`}>
                <ErrorMessage>{t(`errors.${error.code}`, {
                  ...limits, ...('item' in error && { item: numbers.format(error.item) }),
                })}</ErrorMessage>
              </div>
            )}
            <div className={actions}>
              <Button type="submit">{t('redact')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(redactionExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset({ source: '', rules: '' })}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? report.total ? t('summary', { total: numbers.format(report.total) }) : t('noMatches') : t('waiting')}
            {report && report.total > 0 && missing > 0 && <> {t('unmatched', { count: numbers.format(missing) })}</>}
          </p>
          {report && (
            <details className="rounded-md border p-3 text-sm">
              <summary className="cursor-pointer font-medium">{t('counts')}</summary>
              <dl className="mt-2 divide-y">
                {report.matches.map(({ name, count }) => (
                  <div key={name} className="flex justify-between gap-3 py-2">
                    <dt className="min-w-0 wrap-anywhere font-mono"><bdi dir="ltr">{JSON.stringify(name)}</bdi></dt>
                    <dd className="shrink-0 tabular-nums"><bdi>{numbers.format(count)}</bdi></dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {report?.output && (
            <Output value={report.output} fixedHeight label={t('output')} actionsClassName={actions}
              filename="redacted.json" mimeType="application/json;charset=utf-8" />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
