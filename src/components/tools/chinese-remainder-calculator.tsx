import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { solveChineseRemainder, CrtError } from '@/lib/chinese-remainder';

export function ChineseRemainderCalculator() {
  const t = useTranslations('crt'), w = useTranslations('workbench');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<ReturnType<typeof solveChineseRemainder>>();
  const [error, setError] = useState<CrtError>();
  const ref = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(solveChineseRemainder(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof CrtError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  return <Workbench toolId="chinese-remainder-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field htmlFor="crt-input" label={t('input')}>
            <Textarea id="crt-input" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="min-h-40 max-h-64 font-mono" aria-invalid={!!error} aria-describedby={`crt-hint${error ? ' crt-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset(); }} />
          </Field>
          <p id="crt-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="crt-error"><ErrorMessage>{error ? t(`errors.${error.code}`, { line: error.line }) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('2, 3\n3, 5\n2, 7'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p data-testid="crt-status" className="rounded-md border bg-muted/40 p-3 text-sm">{t(result.solution === null ? 'absent' : 'exists')}</p>
            {result.solution !== null && <>
              <dl className="space-y-3">{[['solution', result.solution], ['period', result.period]].map(([key, value]) => <div key={key} className="rounded-md border p-3">
                <dt id={`crt-label-${key}`} className="text-sm text-muted-foreground">{t(key!)}</dt>
                <dd data-testid={`crt-${key}`} tabIndex={0} aria-labelledby={`crt-label-${key}`} dir="ltr" className="mt-1 max-h-40 overflow-auto break-all font-mono focus-visible:outline-2 focus-visible:outline-ring">{value}</dd>
              </div>)}</dl>
              <p className="text-sm text-muted-foreground">{t('family')}</p>
            </>}
            {result.conflict && <div data-testid="crt-conflict" className="space-y-2 rounded-md border p-3 text-sm">
              <p>{t('conflict', { line: result.conflict.line })}</p>
              <p dir="ltr" className="break-all font-mono">gcd = {result.conflict.gcd}; Δ = {result.conflict.difference}<br />Δ mod gcd = {result.conflict.remainder} ≠ 0</p>
            </div>}
            <p className="text-sm font-medium">{t(result.solution === null ? 'normalized' : 'verification')}</p>
            <ol tabIndex={0} aria-label={t('normalized')} data-testid="crt-rows" className="max-h-80 space-y-2 overflow-auto rounded-md border p-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">
              {result.rows.map((row, index) => <li key={row.line} className="space-y-1 border-b pb-2 last:border-0 last:pb-0">
                <span className="text-muted-foreground">{t('line', { line: row.line })}</span>
                <p dir="ltr" className="break-all font-mono">x ≡ {row.residue} (mod {row.modulus}){result.solution !== null ? `; r mod ${row.modulus} = ${result.checks[index].remainder} ✓` : ''}</p>
              </li>)}
            </ol>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('report')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={JSON.stringify(result)} value={JSON.stringify(result, null, 2)} filename="chinese-remainder.json" label={t('report')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
