import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { calculateGcdLcm, GcdLcmError, type GcdLcmResult } from '@/lib/gcd-lcm-calculator'

export function GcdLcmCalculator() {
  const t = useTranslations('gcdLcm'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<GcdLcmResult>()
  const [error, setError] = useState<GcdLcmError>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(calculateGcdLcm(input)) }
    catch (caught) {
      if (!(caught instanceof GcdLcmError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  const report = result ? `${t('numbers')}:\n${result.numbers.join('\n')}\n\n${t('gcd')}: ${result.gcd}\n${t('lcm')}: ${result.lcm}` : ''
  return <Workbench toolId="gcd-lcm-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="gcd-input">
            <Textarea id="gcd-input" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-64 field-sizing-fixed font-mono" aria-invalid={!!error} aria-describedby={`gcd-hint${error ? ' gcd-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="gcd-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="gcd-error"><ErrorMessage>{error && t(`errors.${error.code}`, { line: error.line })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('48\n-180\n120'); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'mathHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={JSON.stringify(result)} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0">
          <p role="status" className="text-sm">{t('count', { count: result.numbers.length })}</p>
          <div className="[&_textarea]:h-32"><Output label={t('gcd')} value={result.gcd} filename="gcd.txt" /></div>
          <div className="[&_textarea]:h-32"><Output label={t('lcm')} value={result.lcm} filename="lcm.txt" /></div>
          <div className="[&_textarea]:h-64"><Output label={t('report')} value={report} filename="gcd-lcm-report.txt" dir="auto" /></div>
          <div className="[&_textarea]:h-64"><Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="gcd-lcm.json" /></div>
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
