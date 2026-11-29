import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { calculateModularInverse, ModularInverseError, type InverseField } from '@/lib/modular-inverse';

export function ModularInverseCalculator() {
  const t = useTranslations('modularInverse'), w = useTranslations('workbench');
  const [value, setValue] = useState(''), [modulus, setModulus] = useState('');
  const [result, setResult] = useState<ReturnType<typeof calculateModularInverse>>();
  const [error, setError] = useState<ModularInverseError>();
  const valueRef = useRef<HTMLInputElement>(null), modulusRef = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(calculateModularInverse(value, modulus)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof ModularInverseError)) throw caught;
      setResult(undefined); setError(caught);
      (caught.field === 'value' ? valueRef : modulusRef).current?.focus();
    }
  }
  const rows = result ? [
    ...(result.inverse === null ? [] : [['inverse', result.inverse]]),
    ['normalized', result.normalized], ['gcd', result.gcd], ['x', result.x], ['y', result.y],
  ] : [];
  const report = result ? [
    `a = ${result.a}; m = ${result.modulus}`, t(result.inverse === null ? 'absent' : 'exists'),
    ...rows.map(([key, text]) => `${t(key)}: ${text}`),
    `${t('identity')}: ${result.identity}`,
    ...(result.verification ? [`${t('verification')}: ${result.verification}`] : []),
  ].join('\n') : '';
  return <Workbench toolId="modular-inverse-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          {(['value', 'modulus'] as InverseField[]).map(field => <Field key={field} htmlFor={`inverse-${field}`} label={t(field)}>
            <Input id={`inverse-${field}`} ref={field === 'value' ? valueRef : modulusRef} dir="ltr" autoComplete="off" spellCheck={false} className="font-mono"
              value={field === 'value' ? value : modulus} aria-invalid={error?.field === field}
              aria-describedby={`inverse-hint${error?.field === field ? ' inverse-error' : ''}`}
              onChange={event => { (field === 'value' ? setValue : setModulus)(event.target.value); reset(); }} />
          </Field>)}
          <p id="inverse-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="inverse-error"><ErrorMessage>{error ? t(`errors.${error.code}`) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setValue('17'); setModulus('3120'); reset(); valueRef.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setValue(''); setModulus(''); reset(); valueRef.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="inverse-status">{t(result.inverse === null ? 'absent' : 'exists')}</p>
            <dl className="grid gap-3 sm:grid-cols-2">{rows.map(([key, text]) => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd dir="ltr" className="mt-1 break-all font-mono" data-testid={`inverse-${key}`}>{text}</dd>
            </div>)}</dl>
            <div className="space-y-2 rounded-md border p-3">
              <p className="text-sm text-muted-foreground">{t('identity')}</p>
              <p dir="ltr" className="break-all font-mono text-sm" data-testid="inverse-identity">{result.identity}</p>
              {result.verification && <>
                <p className="text-sm text-muted-foreground">{t('verification')}</p>
                <p dir="ltr" className="break-all font-mono text-sm" data-testid="inverse-verification">{result.verification}</p>
              </>}
            </div>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('report')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={report} value={report} filename="modular-inverse.txt" label={t('report')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
