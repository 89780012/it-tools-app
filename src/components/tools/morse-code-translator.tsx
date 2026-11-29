import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { convertMorse, MorseError, MORSE_ALPHABET, MORSE_TEXT_EXAMPLE, MORSE_CODE_EXAMPLE, type MorseMode, type MorseResult } from '@/lib/morse';

export function MorseCodeTranslator() {
  const t = useTranslations('morse'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [mode, setMode] = useState<MorseMode>('encode');
  const [result, setResult] = useState<MorseResult>(), [error, setError] = useState<MorseError>();
  const ref = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(convertMorse(input, mode)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof MorseError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  return <Workbench toolId="morse-code-translator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="morse-mode">
            <select id="morse-mode" className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={mode}
              onChange={event => { setMode(event.target.value as MorseMode); reset(); }}>
              <option value="encode">{t('encode')}</option><option value="decode">{t('decode')}</option>
            </select>
          </Field>
          <Field label={t(mode === 'encode' ? 'textInput' : 'codeInput')} htmlFor="morse-input">
            <Textarea id="morse-input" ref={ref} dir="ltr" spellCheck={false} autoCapitalize="off" className="min-h-48 font-mono"
              value={input} onChange={event => { setInput(event.target.value); reset(); }}
              aria-invalid={!!error} aria-describedby={`morse-hint${error ? ' morse-error' : ''}`}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
            <p id="morse-hint" className="text-sm text-muted-foreground">{t(mode === 'encode' ? 'textHint' : 'codeHint')}</p>
          </Field>
          <div id="morse-error"><ErrorMessage>{error && t(`errors.${error.code}`, { index: error.index, point: error.point })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'encode' ? MORSE_TEXT_EXAMPLE : MORSE_CODE_EXAMPLE); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('rules')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-medium">{t('reference')}</summary>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" dir="ltr">
            {Object.entries(MORSE_ALPHABET).map(([letter, code]) => <div key={letter} className="flex justify-between gap-2 rounded bg-muted p-2 font-mono text-xs">
              <dt>{letter}</dt><dd>{code}</dd>
            </div>)}
          </dl>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p className="text-sm" data-testid="morse-counts">{t('counts', { symbols: result.symbols, words: result.words })}</p>
            <Output key={`${mode}:${result.output}`} value={result.output} filename={mode === 'encode' ? 'morse-code.txt' : 'decoded-text.txt'} label={t('output')} />
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
