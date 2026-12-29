import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { checkCorsResponse, corsExample, corsRequestFieldLimit, corsResponseTypes, type CorsInput } from '@/lib/cors-response-checker'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'cors-response-checker'
const empty: CorsInput = { origin: '', type: 'actual', credentials: false, method: '', requestHeaders: '', response: '' }
const inputClass = 'text-left font-mono text-sm'

export default function CorsResponseChecker() {
  const t = useTranslations('corsResponseChecker')
  const w = useTranslations('workbench')
  const headers = useTranslations('httpHeaders')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof checkCorsResponse>>()
  const originRef = useRef<HTMLInputElement>(null)
  const preflight = input.type === 'preflight'
  const issue = result?.ok === false ? result.issue : undefined
  const report = result?.ok ? result.report : undefined

  function update(next: CorsInput) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: CorsInput) {
    update(next)
    originRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = checkCorsResponse(input)
    setResult(next)
    if (!next.ok) {
      const field = event.currentTarget.elements.namedItem(next.issue.field)
      if (field instanceof HTMLElement) field.focus()
    }
  }

  function control(field: 'origin' | 'method' | 'requestHeaders' | 'response') {
    return {
      id: `${id}-${field}`,
      name: field,
      dir: 'ltr' as const,
      value: input[field],
      autoCapitalize: 'off',
      autoComplete: 'off',
      spellCheck: false,
      'aria-invalid': issue?.field === field || undefined,
      'aria-describedby': `${id}-${field}-hint${issue?.field === field ? ` ${id}-error` : ''}`,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ ...input, [field]: event.currentTarget.value }),
    }
  }

  const errorText = issue?.code === 'headerBlock'
    ? `${issue.error.line ? `${headers('line', { line: number.format(issue.error.line) })} ` : ''}${headers(issue.error.code)}`
    : issue && t(`errors.${issue.code}`, { limit: number.format(corsRequestFieldLimit) })

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('origin')} htmlFor={`${id}-origin`}>
              <Input {...control('origin')} ref={originRef} required placeholder={corsExample.origin} className={inputClass} />
              <p id={`${id}-origin-hint`} className="text-sm text-muted-foreground">{t('originHint')}</p>
            </Field>
            <Field label={t('type')} htmlFor={`${id}-type`}>
              <select
                id={`${id}-type`}
                value={input.type}
                onChange={event => update({ ...input, type: event.currentTarget.value as CorsInput['type'] })}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {corsResponseTypes.map(type => <option key={type} value={type}>{t(type)}</option>)}
              </select>
            </Field>
            <div className="space-y-1">
              <label className="flex w-fit items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={input.credentials} aria-describedby={`${id}-credentials-hint`}
                  onChange={event => update({ ...input, credentials: event.currentTarget.checked })}
                  className="size-4 shrink-0 accent-primary" />
                {t('credentials')}
              </label>
              <p id={`${id}-credentials-hint`} className="text-sm text-muted-foreground">{t('credentialsHint')}</p>
            </div>
            {preflight && (
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <Field label={t('method')} htmlFor={`${id}-method`}>
                  <Input {...control('method')} required placeholder={corsExample.method} className={inputClass} />
                  <p id={`${id}-method-hint`} className="wrap-anywhere text-sm text-muted-foreground">{t('methodHint')}</p>
                </Field>
                <Field label={t('requestHeaders')} htmlFor={`${id}-requestHeaders`}>
                  <Textarea {...control('requestHeaders')} rows={2} placeholder={corsExample.requestHeaders}
                    className={`min-h-9 max-h-36 resize-y wrap-anywhere ${inputClass}`} />
                  <p id={`${id}-requestHeaders-hint`} className="wrap-anywhere text-sm text-muted-foreground">{t('requestHeadersHint')}</p>
                </Field>
              </div>
            )}
            <Field label={t('response')} htmlFor={`${id}-response`}>
              <Textarea {...control('response')} required
                className={`h-56 resize-y field-sizing-fixed wrap-anywhere max-[360px]:h-72 ${inputClass}`} />
              <p id={`${id}-response-hint`} className="text-sm text-muted-foreground">{t('responseHint')}</p>
            </Field>
            {issue && <div id={`${id}-error`}><ErrorMessage>{errorText}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('check')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(corsExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(empty)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
          <p role="status" className="text-sm font-medium">
            {report ? t(report.passed ? 'success' : 'failure') : t('waiting')}
          </p>
          {report && (
            <>
              {report.status !== null && <p className="text-sm text-muted-foreground"><bdi dir="ltr">HTTP {report.status}</bdi></p>}
              <ul aria-label={t('checksLabel')} className="space-y-2">
                {report.checks.map(check => (
                  <li key={check.code} className="space-y-1 rounded-md border px-3 py-2 text-sm">
                    <span className={check.passed ? 'font-medium' : 'font-medium text-destructive'}>
                      {t(check.passed ? 'passed' : 'failed')}
                    </span>
                    <p className="wrap-anywhere">{t(`checks.${check.code}`)}</p>
                    {'names' in check && <p className="wrap-anywhere font-mono"><bdi dir="ltr">{check.names.join(', ')}</bdi></p>}
                  </li>
                ))}
              </ul>
              <Output value={JSON.stringify(report, null, 2)} filename="cors-report.json" mimeType="application/json"
                label={t('report')} showPreview={false} copyError={t('copyError')} />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
