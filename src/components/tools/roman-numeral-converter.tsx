import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { convertRoman, RomanError, type RomanMode, type RomanResult } from '@/lib/roman-numerals';

export function RomanNumeralConverter() {
  const t = useTranslations('roman'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [mode, setMode] = useState<RomanMode>('encode');
  const [result, setResult] = useState<RomanResult>(), [error, setError] = useState<RomanError>();
  const ref = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(convertRoman(input, mode)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof RomanError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  return <Workbench toolId="roman-numeral-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="roman-mode">
            <select id="roman-mode" className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={mode}
              onChange={event => { setMode(event.target.value as RomanMode); reset(); }}>
              <option value="encode">{t('encode')}</option><option value="decode">{t('decode')}</option>
            </select>
          </Field>
          <Field label={t(mode === 'encode' ? 'decimalInput' : 'romanInput')} htmlFor="roman-input">
            <Input id="roman-input" ref={ref} dir="ltr" spellCheck={false} autoCapitalize="off" autoComplete="off"
              inputMode={mode === 'encode' ? 'numeric' : 'text'} className="font-mono" value={input}
              onChange={event => { setInput(event.target.value); reset(); }}
              aria-invalid={!!error} aria-describedby={`roman-hint${error ? ' roman-error' : ''}`}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
            <p id="roman-hint" className="text-sm text-muted-foreground">{t(mode === 'encode' ? 'decimalHint' : 'romanHint')}</p>
          </Field>
          <div id="roman-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'encode' ? '1984' : 'MCMLXXXIV'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('rules')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-medium">{t('reference')}</summary>
          <dl dir="ltr" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries({ I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }).map(([symbol, value]) =>
              <div key={symbol} className="flex justify-between gap-2 rounded bg-muted p-2 font-mono text-sm"><dt>{symbol}</dt><dd>{value}</dd></div>)}
          </dl>
          <p className="mt-3 break-words font-mono text-sm" dir="ltr">IV = 4 · IX = 9 · XL = 40 · XC = 90 · CD = 400 · CM = 900</p>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p dir="ltr" className="break-all font-mono text-lg" data-testid="roman-equation">{result.decimal} = {result.roman}</p>
            <Output key={`${mode}:${result.roman}`} value={mode === 'encode' ? result.roman : String(result.decimal)}
              filename={mode === 'encode' ? 'roman-numeral.txt' : 'decimal-number.txt'} label={t('output')} />
            <table className="w-full text-sm">
              <caption className="mb-2 text-start font-medium">{t('decomposition')}</caption>
              <thead><tr className="border-b text-start"><th scope="col" className="p-2 text-start">{t('place')}</th><th scope="col" className="p-2 text-start">{t('romanColumn')}</th><th scope="col" className="p-2 text-start">{t('decimalColumn')}</th></tr></thead>
              <tbody>{result.parts.map(part => <tr key={part.place} className="border-b">
                <th scope="row" className="p-2 text-start font-normal">{t(part.place)}</th>
                <td className="p-2 font-mono" dir="ltr">{part.roman}</td><td className="p-2 font-mono" dir="ltr">{part.value}</td>
              </tr>)}</tbody>
            </table>
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
