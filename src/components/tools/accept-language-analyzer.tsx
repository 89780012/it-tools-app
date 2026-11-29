import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { analyzeAcceptLanguage, AcceptLanguageError } from '@/lib/accept-language';

export function AcceptLanguageAnalyzer() {
  const t = useTranslations('acceptLanguage'), w = useTranslations('workbench');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<ReturnType<typeof analyzeAcceptLanguage>>();
  const [error, setError] = useState<AcceptLanguageError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(analyzeAcceptLanguage(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof AcceptLanguageError)) throw caught;
      setResult(undefined); setError(caught); inputRef.current?.focus();
    }
  }
  return <Workbench toolId="accept-language-analyzer">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field htmlFor="language-header" label={t('input')}>
            <Textarea id="language-header" ref={inputRef} dir="ltr" autoComplete="off" spellCheck={false} className="min-h-32 max-h-64 font-mono"
              value={input} aria-invalid={!!error} aria-describedby={`language-hint${error ? ' language-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset(); }} />
          </Field>
          <p id="language-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="language-error"><ErrorMessage>{error ? t(`errors.${error.code}`, { item: error.item }) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('Accept-Language: fr-CA, fr;q=0.9, en;q=0.8, de;q=0.8, *;q=0'); reset(); inputRef.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p className="text-sm text-muted-foreground">{t('order')}</p>
            <ol tabIndex={0} aria-label={t('order')} className="max-h-96 space-y-2 overflow-auto rounded-md focus-visible:outline-2 focus-visible:outline-ring" data-testid="language-preferences">
              {result.preferences.map(row => <li key={row.position} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border p-3 text-sm">
                <span className="text-muted-foreground">{t('position', { item: row.position })}</span>
                <code dir="ltr" className="min-w-0 break-all">{row.range}</code>
                <span dir="ltr" className="font-mono">q={row.quality}</span>
                <span>{t(row.acceptable ? 'accepted' : 'excluded')}</span>
              </li>)}
            </ol>
            <Field label={t('normalized')}><p dir="ltr" tabIndex={0} role="region" aria-label={t('normalized')} className="max-h-40 overflow-auto break-all rounded-md bg-muted p-3 font-mono text-sm focus-visible:outline-2 focus-visible:outline-ring" data-testid="language-normalized">{result.normalizedHeader}</p></Field>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('report')}</summary>
              <div className="mt-3 [&_textarea]:min-h-40 [&_textarea]:max-h-80"><Output key={JSON.stringify(result)} value={JSON.stringify(result, null, 2)} filename="accept-language.json" label={t('report')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
