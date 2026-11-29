import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { analyzeHsts, HstsError } from '@/lib/hsts'

export function HstsAnalyzer() {
  const t = useTranslations('hsts'), w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof analyzeHsts>>()
  const [error, setError] = useState<HstsError>()
  const inputRef = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(analyzeHsts(input)) }
    catch (caught) {
      if (!(caught instanceof HstsError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const values = result ? {
    seconds: result.seconds,
    duration: t('durationValue', result.duration),
    subdomains: t(result.includeSubDomains ? 'yes' : 'no'),
    minimumAge: t(result.minimumAge ? 'yes' : 'no'),
    preload: t(result.preload ? 'yes' : 'no'),
    eligibility: t(result.preloadDirectives ? 'yes' : 'no'),
    extensions: result.extensions.map(item => item.name).join(', ') || t('none'),
  } : undefined
  const report = values && result ? [t(result.enabled ? 'enabled' : 'disabled'), ...Object.entries(values).map(([key, value]) => `${t(key)}: ${value}`), '', t('normalized') + ':', result.normalized, '', t('semanticsHelp'), t('preloadHelp'), t('scopeHelp')].join('\n') : ''
  return <Workbench toolId="hsts-analyzer">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('header')} htmlFor="hsts-header">
            <Input id="hsts-header" ref={inputRef} dir="ltr" autoComplete="off" spellCheck={false}
              value={input} aria-invalid={!!error} aria-describedby="hsts-hint hsts-error"
              placeholder="max-age=31536000; includeSubDomains; preload"
              onChange={event => { setInput(event.target.value); reset() }} />
            <p id="hsts-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="hsts-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('max-age=31536000; includeSubDomains; preload'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'semanticsHelp', 'preloadHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {values && result ? <>
            <p data-testid="hsts-status" className="rounded-md border p-3 font-medium">{t(result.enabled ? 'enabled' : 'disabled')}</p>
            <dl className="space-y-3">{Object.entries(values).map(([key, value]) => <div key={key}>
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`hsts-${key}`} dir={['seconds', 'extensions'].includes(key) ? 'ltr' : undefined} className="mt-1 break-words text-sm [overflow-wrap:anywhere]">{value}</dd>
            </div>)}</dl>
            <p className="text-sm text-muted-foreground">{t('preloadHelp')}</p>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
        {result && <div className="[&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-64 space-y-4">
          <Output key={result.normalized} value={result.normalized} label={t('normalized')} filename="strict-transport-security.txt" />
          <Output key={report} value={report} label={t('report')} filename="hsts-report.txt" />
        </div>}
      </Panel>
    </div>
  </Workbench>
}
