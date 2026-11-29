import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { IBAN_LENGTHS, IbanError, inspectIban, type IbanResult } from '@/lib/iban';

export function IbanValidator() {
  const t = useTranslations('iban'), w = useTranslations('workbench');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<IbanResult>();
  const [error, setError] = useState<IbanError>();
  const ref = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      const value = inspectIban(input); setResult(value); setError(undefined);
      if (!value.valid) ref.current?.focus();
    } catch (caught) {
      if (!(caught instanceof IbanError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  const failed = !!error || result?.valid === false;
  const rows = result ? [
    ['compact', result.compact], ['grouped', result.grouped], ['country', result.country],
    ['length', String(result.length)], ['checkDigits', result.checkDigits],
    ['expectedDigits', result.expectedDigits], ['remainder', String(result.remainder)],
  ] : [];
  const summary = result ? [t(result.valid ? 'valid' : 'invalid'), ...rows.map(([key, value]) => `${t(key)}: ${value}`), t('scope')].join('\n') : '';
  return <Workbench toolId="iban-validator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="iban-input">
            <Input ref={ref} id="iban-input" value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="font-mono" aria-invalid={failed} aria-describedby={`iban-hint${failed ? ' iban-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset(); }} />
          </Field>
          <p id="iban-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="iban-error"><ErrorMessage>{error ? t(`errors.${error.code}`, { expected: error.expected, actual: error.actual }) : result?.valid === false ? t('invalid') : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('GB82 WEST 1234 5698 7654 32'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <p className="text-sm text-muted-foreground">{t('diagnostic')}</p>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('supported', { count: Object.keys(IBAN_LENGTHS).length })}</summary>
          <p className="mt-3 text-muted-foreground">{t('registry')}</p>
          <p dir="ltr" tabIndex={0} role="region" aria-label={t('supported', { count: Object.keys(IBAN_LENGTHS).length })} className="mt-2 max-h-48 overflow-y-auto break-words font-mono leading-relaxed focus-visible:outline-2 focus-visible:outline-ring">{Object.entries(IBAN_LENGTHS).map(([code, length]) => `${code}: ${length}`).join(' · ')}</p>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            {result.valid && <p className="rounded-md border p-3 font-medium" data-testid="iban-valid">{t('valid')}</p>}
            <dl className="grid gap-3 sm:grid-cols-2">{rows.map(([key, value]) => <div key={key} className={`min-w-0 rounded-md border p-3 ${key === 'compact' || key === 'grouped' ? 'sm:col-span-2' : ''}`}>
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd className="mt-1 break-all font-mono" data-testid={`iban-${key}`}><bdi>{value}</bdi></dd>
            </div>)}</dl>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('summary')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={summary} value={summary} filename="iban-report.txt" label={t('summary')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
