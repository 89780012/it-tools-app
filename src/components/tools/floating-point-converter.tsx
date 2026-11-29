import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { convertFloat, FloatError, type FloatResult, type FloatMode, type FloatWidth } from '@/lib/floating-point';

export function FloatingPointConverter() {
  const t = useTranslations('floatingPoint'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [width, setWidth] = useState<FloatWidth>(32), [mode, setMode] = useState<FloatMode>('decimal');
  const [result, setResult] = useState<FloatResult>(), [error, setError] = useState<FloatError>();
  const ref = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(convertFloat(input, width, mode)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof FloatError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  const rows: [string, string][] = result ? [
    ['decimal', result.decimal], ['hex', result.hex], ['binary', result.binary],
    ['kind', t(`kinds.${result.kind}`)], ['sign', result.sign],
    ['exponentBits', result.exponentBits], ['storedExponent', String(result.storedExponent)],
    ['exponent', result.exponent === null ? t('na') : String(result.exponent)],
    ['fractionBits', result.fractionBits], ['significand', result.significand ?? t('na')],
  ] : [];
  const report = [`${t('width')}:\n${width}`, ...rows.map(([key, value]) => `${t(key)}:\n${value}`)].join('\n\n');
  return <Workbench toolId="floating-point-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="float-width" label={t('width')}><select id="float-width" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={width} onChange={e => { setWidth(Number(e.target.value) as FloatWidth); reset(); }}>
              <option value="32">{t('float32')}</option><option value="64">{t('float64')}</option>
            </select></Field>
            <Field htmlFor="float-mode" label={t('mode')}><select id="float-mode" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={mode} onChange={e => { setMode(e.target.value as FloatMode); reset(); }}>
              {(['decimal', 'hex', 'binary'] as const).map(key => <option key={key} value={key}>{t(key)}</option>)}
            </select></Field>
          </div>
          <Field htmlFor="float-input" label={t('input')}><Input id="float-input" ref={ref} dir="ltr" value={input} autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby="float-hint float-error" onChange={e => { setInput(e.target.value); reset(); }} /></Field>
          <p id="float-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="float-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'decimal' ? '0.1' : mode === 'hex' ? (width === 32 ? '3DCCCCCD' : '3FB999999999999A') : (width === 32 ? '00111101110011001100110011001101' : '0011111110111001100110011001100110011001100110011001100110011010')); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('formula')}</p>
      </Panel>
      <Panel title={w('result')}><div aria-live="polite" className="space-y-4">
        {result ? <>
          <dl className="space-y-3" data-testid="float-result">{rows.map(([key, value]) => <div key={key}>
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd data-testid={`float-${key}`} className="break-all font-mono text-sm" dir={key === 'kind' || value === t('na') ? undefined : 'ltr'}>{value}</dd>
          </div>)}</dl>
          <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">{t('report')}</summary><div className="mt-3 [&_textarea]:max-h-80"><Output key={report} value={report} filename="ieee754-report.txt" label={t('report')} /></div></details>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </div></Panel>
    </div>
  </Workbench>;
}
