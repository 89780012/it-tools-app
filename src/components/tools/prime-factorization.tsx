import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { factorInteger, factorExpression, FactorizationError, type FactorizationResult } from '@/lib/prime-factorization'

export function PrimeFactorization() {
  const t = useTranslations('primeFactorization'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<FactorizationResult>()
  const [error, setError] = useState<FactorizationError>()
  const ref = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(factorInteger(input)) }
    catch (caught) {
      if (!(caught instanceof FactorizationError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  const report = result ? [
    `${t('number')}: ${result.number}`,
    `${t('powers')}: ${factorExpression(result)}`,
    `${t('expanded')}: ${factorExpression(result, true)}`,
    `${t('classification')}: ${t(result.factors.length === 1 && result.factors[0].exponent === 1 ? 'prime' : 'composite')}`,
    `${t('divisorCount')}: ${result.divisorCount}`,
    `${t('totient')}: ${result.totient}`,
  ].join('\n') : ''
  return <Workbench toolId="prime-factorization">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="factor-input">
            <Input id="factor-input" ref={ref} value={input} dir="ltr" inputMode="numeric" autoComplete="off" spellCheck={false}
              className="font-mono" aria-invalid={!!error} aria-describedby={`factor-hint${error ? ' factor-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="factor-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="factor-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('360'); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'mathHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t(result.factors.length === 1 && result.factors[0].exponent === 1 ? 'prime' : 'composite')}</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {(['number', 'divisorCount', 'totient'] as const).map(key => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`factor-${key}`} dir="ltr" className="mt-1 break-all font-mono">{result[key]}</dd>
            </div>)}
          </dl>
          <div role="region" aria-label={t('factors')} tabIndex={0} className="max-h-64 overflow-auto rounded-md border">
            <table className="w-full text-sm"><thead className="bg-muted"><tr>{['factor', 'exponent'].map(key => <th scope="col" className="p-2 text-start" key={key}>{t(key)}</th>)}</tr></thead>
              <tbody>{result.factors.map(factor => <tr className="border-t" key={factor.prime}><td className="p-2 font-mono" dir="ltr">{factor.prime}</td><td className="p-2 font-mono" dir="ltr">{factor.exponent}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:max-h-64">
            <div className="[&_textarea]:min-h-24"><Output key={'p' + result.number} label={t('powers')} value={factorExpression(result)} filename="prime-factors.txt" /></div>
            <div className="[&_textarea]:min-h-40"><Output key={'r' + result.number} label={t('report')} value={report} filename="factorization-report.txt" dir="auto" /></div>
            <div className="[&_textarea]:min-h-64"><Output key={'j' + result.number} label={t('json')} value={JSON.stringify(result, null, 2)} filename="factorization.json" /></div>
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
