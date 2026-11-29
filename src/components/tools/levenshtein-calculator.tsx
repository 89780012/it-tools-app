import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { compareLevenshtein, LevenshteinError } from '@/lib/levenshtein'

export function LevenshteinCalculator() {
  const t = useTranslations('levenshtein'), w = useTranslations('workbench'), locale = useLocale()
  const [source, setSource] = useState(''), [target, setTarget] = useState('')
  const [result, setResult] = useState<ReturnType<typeof compareLevenshtein>>()
  const [error, setError] = useState<LevenshteinError>()
  const sourceRef = useRef<HTMLTextAreaElement>(null), targetRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(compareLevenshtein(source, target)) }
    catch (caught) {
      if (!(caught instanceof LevenshteinError)) throw caught
      setError(caught); (caught.field === 'source' ? sourceRef : targetRef).current?.focus()
    }
  }
  const similarity = result ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(result.similarity) : ''
  const report = result ? [
    `${t('source')}: ${JSON.stringify(source)}`, `${t('target')}: ${JSON.stringify(target)}`,
    `${t('distance')}: ${result.distance}`, `${t('similarity')}: ${similarity}`,
    `${t('sourceLength')}: ${result.sourceLength}`, `${t('targetLength')}: ${result.targetLength}`,
    ...Object.entries(result.counts).map(([key, count]) => `${t(`operations.${key}`)}: ${count}`),
    '', t('alignment'), ...result.alignment.map((step, index) => `${index + 1}. ${t(`operations.${step.operation}`)}: ${step.source === null ? t('gap') : JSON.stringify(step.source)} → ${step.target === null ? t('gap') : JSON.stringify(step.target)}`),
    '', t('rulesHelp'), t('unicodeHelp'), t('scoreHelp'),
  ].join('\n') : ''
  return <Workbench toolId="levenshtein-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          {(['source', 'target'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`levenshtein-${field}`}>
            <Textarea id={`levenshtein-${field}`} ref={field === 'source' ? sourceRef : targetRef} dir="auto" spellCheck={false} autoComplete="off"
              className="min-h-28 max-h-64 font-mono field-sizing-fixed" value={field === 'source' ? source : target}
              aria-invalid={error?.field === field} aria-describedby={`levenshtein-hint levenshtein-${field}-error`}
              onChange={event => { (field === 'source' ? setSource : setTarget)(event.target.value); reset() }} />
            <div id={`levenshtein-${field}-error`}><ErrorMessage>{error?.field === field && t(`errors.${error.code}`)}</ErrorMessage></div>
          </Field>)}
          <p id="levenshtein-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setSource('kitten'); setTarget('sitting'); reset(); sourceRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setSource(''); setTarget(''); reset(); sourceRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['rulesHelp', 'unicodeHelp', 'scoreHelp', 'alignmentHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t('complete')}</p>
          <dl className="grid grid-cols-2 gap-3">
            {Object.entries({ distance: result.distance, similarity, sourceLength: result.sourceLength, targetLength: result.targetLength }).map(([key, value]) => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt><dd data-testid={`levenshtein-${key}`} className="mt-1 break-words text-lg font-semibold">{value}</dd>
            </div>)}
          </dl>
          <dl className="grid grid-cols-2 gap-2 text-sm">{Object.entries(result.counts).map(([key, value]) => <div key={key}>{t(`operations.${key}`)}: <span data-testid={`levenshtein-${key}`}>{value}</span></div>)}</dl>
          <div>
            <h2 className="mb-2 text-sm font-medium">{t('alignment')}</h2>
            {result.alignment.length ? <div role="region" aria-label={t('alignment')} tabIndex={0} className="max-h-80 overflow-auto rounded-md border">
              <table className="w-full table-fixed text-sm">
                <thead className="sticky top-0 bg-muted"><tr>{['source', 'operation', 'target'].map(key => <th key={key} scope="col" className="p-2 text-start [overflow-wrap:anywhere]">{t(key)}</th>)}</tr></thead>
                <tbody>{result.alignment.map((step, index) => <tr key={index} className="border-t">
                  <td dir="auto" className="p-2 font-mono [overflow-wrap:anywhere]">{step.source === null ? t('gap') : JSON.stringify(step.source)}</td>
                  <td className="p-2 [overflow-wrap:anywhere]">{t(`operations.${step.operation}`)}</td>
                  <td dir="auto" className="p-2 font-mono [overflow-wrap:anywhere]">{step.target === null ? t('gap') : JSON.stringify(step.target)}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="text-sm text-muted-foreground">{t('noSteps')}</p>}
          </div>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
            <Output key={report} value={report} label={t('report')} filename="levenshtein-report.txt" dir="auto" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
