import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { calculateRetryAfter, RetryAfterError, type RetryField } from '@/lib/retry-after'

export function RetryAfterCalculator() {
  const t = useTranslations('retryAfter'), w = useTranslations('workbench')
  const [header, setHeader] = useState(''), [reference, setReference] = useState('')
  const [result, setResult] = useState<ReturnType<typeof calculateRetryAfter>>()
  const [error, setError] = useState<RetryAfterError>()
  const headerRef = useRef<HTMLInputElement>(null), referenceRef = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault()
    reset()
    try { setResult(calculateRetryAfter(header, reference)) }
    catch (caught) {
      if (!(caught instanceof RetryAfterError)) throw caught
      setError(caught)
      ;(caught.field === 'header' ? headerRef : referenceRef).current?.focus()
    }
  }
  const values = result ? {
    kind: t(result.kind), normalized: result.normalized,
    referenceUtc: result.referenceUtc, targetUtc: result.targetUtc,
    retryUtc: result.retryUtc, delayMs: String(result.delayMs), waitSeconds: String(result.waitSeconds),
  } : undefined
  const report = values && result ? [t(result.status), ...Object.entries(values).map(([key, value]) => `${t(key)}: ${value}`), '', t('roundingHelp'), t('scopeHelp')].join('\n') : ''
  return <Workbench toolId="retry-after-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          {(['header', 'reference'] as RetryField[]).map(key => <Field key={key} label={t(key)} htmlFor={`retry-${key}`}>
            <Input id={`retry-${key}`} ref={key === 'header' ? headerRef : referenceRef} dir="ltr" autoComplete="off" spellCheck={false}
              value={key === 'header' ? header : reference} aria-invalid={error?.field === key} aria-describedby={`retry-${key}-hint retry-error`}
              placeholder={key === 'header' ? '120' : '2026-11-29T12:00:00Z'}
              onChange={event => { (key === 'header' ? setHeader : setReference)(event.target.value); reset() }} />
            <p id={`retry-${key}-hint`} className="text-sm text-muted-foreground">{t(`${key}Hint`)}</p>
          </Field>)}
          <Button type="button" variant="outline" onClick={() => { setReference(new Date().toISOString()); reset(); referenceRef.current?.focus() }}>{t('now')}</Button>
          <div id="retry-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setHeader('Sun, 29 Nov 2026 12:02:00 GMT'); setReference('2026-11-29T12:00:00.250Z'); reset(); headerRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setHeader(''); setReference(''); reset(); headerRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'roundingHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {values && result ? <>
            <p data-testid="retry-status" className="rounded-md border p-3 font-medium">{t(result.status)}</p>
            <dl className="space-y-3">{Object.entries(values).map(([key, value]) => <div key={key}>
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`retry-${key}`} dir={key === 'kind' ? undefined : 'ltr'} className="mt-1 break-words font-mono text-sm [overflow-wrap:anywhere]">{value}</dd>
            </div>)}</dl>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
        {result && <div className="[&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64"><Output key={report} value={report} label={t('report')} filename="retry-after-report.txt" /></div>}
      </Panel>
    </div>
  </Workbench>
}
