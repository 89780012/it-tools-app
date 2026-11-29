import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { countSelections, CountingError, type CountingResult } from '@/lib/combinations-permutations'

export function CombinationsPermutations() {
  const t = useTranslations('counting'), w = useTranslations('workbench')
  const [n, setN] = useState(''), [k, setK] = useState(''), [repetition, setRepetition] = useState(false)
  const [result, setResult] = useState<CountingResult>(), [error, setError] = useState<CountingError>()
  const nRef = useRef<HTMLInputElement>(null), kRef = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(countSelections(n, k, repetition)) }
    catch (caught) {
      if (!(caught instanceof CountingError)) throw caught
      setError(caught); (caught.field === 'n' ? nRef : kRef).current?.focus()
    }
  }
  const report = result ? `${t('n')}: ${result.n}\n${t('k')}: ${result.k}\n${t(result.repetition ? 'with' : 'without')}\n\n${t('combinations')}: ${result.combinations}\n${t('permutations')}: ${result.permutations}` : ''
  return <Workbench toolId="combinations-permutations">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          {(['n', 'k'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`counting-${field}`}>
            <Input id={`counting-${field}`} ref={field === 'n' ? nRef : kRef} value={field === 'n' ? n : k}
              dir="ltr" inputMode="numeric" autoComplete="off" spellCheck={false}
              aria-invalid={error?.field === field} aria-describedby={`counting-${field}-hint${error?.field === field ? ' counting-error' : ''}`}
              onChange={event => { (field === 'n' ? setN : setK)(event.target.value); reset() }} />
            <p id={`counting-${field}-hint`} className="text-sm text-muted-foreground">{t(`${field}Hint`)}</p>
          </Field>)}
          <label className="flex cursor-pointer items-start gap-2 text-sm" htmlFor="counting-repetition">
            <input id="counting-repetition" type="checkbox" checked={repetition} className="mt-0.5 size-4 accent-primary"
              aria-describedby="counting-repetition-hint" onChange={event => { setRepetition(event.target.checked); reset() }} />
            {t('repetition')}
          </label>
          <p id="counting-repetition-hint" className="text-sm text-muted-foreground">{t('repetitionHint')}</p>
          <div id="counting-error"><ErrorMessage>{error && t(`errors.${error.code}`, { max: error.max })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setN('52'); setK('5'); setRepetition(false); reset(); nRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setN(''); setK(''); setRepetition(false); reset(); nRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['orderHelp', 'formulaHelp', 'boundaryHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={JSON.stringify(result)} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0">
          <p role="status" className="text-sm">{t('summary', { n: result.n, k: result.k, mode: t(result.repetition ? 'with' : 'without') })}</p>
          <div className="[&_textarea]:h-32"><Output label={t('combinations')} value={result.combinations} filename="combinations.txt" /></div>
          <div className="[&_textarea]:h-32"><Output label={t('permutations')} value={result.permutations} filename="permutations.txt" /></div>
          <div className="[&_textarea]:h-64"><Output label={t('report')} value={report} filename="counting-report.txt" dir="auto" /></div>
          <div className="[&_textarea]:h-64"><Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="counting.json" /></div>
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
