import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { calculateFraction, FractionError, fractionOperations, type FractionOperation } from '@/lib/fraction-calculator';

export function FractionCalculator() {
  const t = useTranslations('fraction'), w = useTranslations('workbench');
  const [left, setLeft] = useState(''), [right, setRight] = useState('');
  const [operation, setOperation] = useState<FractionOperation>('add');
  const [result, setResult] = useState<ReturnType<typeof calculateFraction>>();
  const [error, setError] = useState<FractionError>();
  const leftRef = useRef<HTMLInputElement>(null), rightRef = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(calculateFraction(left, right, operation)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof FractionError)) throw caught;
      setResult(undefined); setError(caught);
      (caught.field === 'right' ? rightRef : leftRef).current?.focus();
    }
  }
  const rows = result ? [['fraction', result.fraction], ['mixed', result.mixed], ['decimal', result.decimal.text]] : [];
  const report = result ? [result.equation, ...rows.map(([key, value]) => `${t(key)}: ${value}`), t('notation'), ...(result.decimal.truncated ? [t('truncated')] : [])].join('\n') : '';
  return <Workbench toolId="fraction-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          {(['left', 'right'] as const).map(field => <Field key={field} htmlFor={`fraction-${field}`} label={t(field)}>
            <Input id={`fraction-${field}`} ref={field === 'left' ? leftRef : rightRef} dir="ltr" autoComplete="off" spellCheck={false} className="font-mono"
              value={field === 'left' ? left : right} aria-invalid={error?.field === field}
              aria-describedby={`fraction-hint${error?.field === field ? ' fraction-error' : ''}`}
              onChange={event => { (field === 'left' ? setLeft : setRight)(event.target.value); reset(); }} />
          </Field>)}
          <Field htmlFor="fraction-operation" label={t('operation')}>
            <select id="fraction-operation" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={operation}
              onChange={event => { setOperation(event.target.value as FractionOperation); reset(); }}>
              {fractionOperations.map(op => <option key={op} value={op}>{t(op)}</option>)}
            </select>
          </Field>
          <p id="fraction-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="fraction-error"><ErrorMessage>{error ? t(`errors.${error.code}`) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setLeft('7/3'); setRight('0.125'); setOperation('add'); reset(); leftRef.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setLeft(''); setRight(''); setOperation('add'); reset(); leftRef.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <p className="text-sm text-muted-foreground">{t('notation')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p data-testid="fraction-equation" dir="ltr" className="break-all rounded-md border p-3 font-mono">{result.equation}</p>
            <dl className="space-y-3">{rows.map(([key, value]) => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd className="mt-1 break-all font-mono" dir="ltr" data-testid={`fraction-${key}`}>{value}</dd>
            </div>)}</dl>
            {result.decimal.truncated && <p className="text-sm text-muted-foreground" data-testid="fraction-truncated">{t('truncated')}</p>}
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('report')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={report} value={report} filename="fraction-result.txt" label={t('report')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
