import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { descriptiveStatistics, statisticNumber, STATISTIC_KEYS, StatisticsError, type StatisticsResult } from '@/lib/descriptive-statistics';

export function DescriptiveStatistics() {
  const t = useTranslations('statistics'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [result, setResult] = useState<StatisticsResult>(), [error, setError] = useState<StatisticsError>();
  const ref = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(descriptiveStatistics(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof StatisticsError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  const rows = result ? STATISTIC_KEYS.map(key => [key, result[key] === null ? t('unavailable') : statisticNumber(result[key])]) : [];
  const report = rows.map(([key, value]) => `${t(`labels.${key}`)}: ${value}`).concat(t('method'), t('precision')).join('\n');
  return <Workbench toolId="descriptive-statistics">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="statistics-input">
            <Textarea id="statistics-input" ref={ref} dir="ltr" autoComplete="off" spellCheck={false}
              className="min-h-48 max-h-96 font-mono" value={input} aria-invalid={!!error}
              aria-describedby={`statistics-hint${error ? ' statistics-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset(); }}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
          </Field>
          <p id="statistics-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="statistics-error"><ErrorMessage>{error && t(`errors.${error.code}`, { index: error.index })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('2, 4, 4, 4, 5, 5, 7, 9'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('method')}</p>
        <p className="text-sm text-muted-foreground">{t('precision')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <dl className="grid gap-3 sm:grid-cols-2">{rows.map(([key, value]) => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(`labels.${key}`)}</dt>
              <dd className="mt-1 break-all font-mono" data-testid={`statistics-${key}`}><bdi>{value}</bdi></dd>
            </div>)}</dl>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('summary')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={report} value={report} filename="statistics-report.txt" label={t('summary')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
