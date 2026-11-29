import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { validateIsbn, IsbnError, ISBN_EXAMPLE, type IsbnResult } from '@/lib/isbn';

export function IsbnConverter() {
  const t = useTranslations('isbn'), w = useTranslations('workbench');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<IsbnResult>();
  const [error, setError] = useState<IsbnError>();
  const ref = useRef<HTMLInputElement>(null);
  function reset() { setResult(undefined); setError(undefined); }
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(validateIsbn(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof IsbnError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  const summary = result ? [t('valid'), `${t('format')}: ${result.format}`, `${t('normalized')}: ${result.normalized}`, `${t('checkDigit')}: ${result.checkDigit}`, `ISBN-10: ${result.isbn10 ?? t('unavailable')}`, `ISBN-13: ${result.isbn13}`].join('\n') : '';
  return <Workbench toolId="isbn-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="isbn-input">
            <Input id="isbn-input" ref={ref} dir="ltr" spellCheck={false} autoComplete="off" className="font-mono" value={input}
              onChange={event => { setInput(event.target.value); reset(); }}
              aria-invalid={!!error} aria-describedby={`isbn-hint${error ? ' isbn-error' : ''}`} />
            <p id="isbn-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="isbn-error"><ErrorMessage>{error && t(`errors.${error.code}`, { expected: error.expected })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(ISBN_EXAMPLE); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('rules')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p className="font-medium text-primary">{t('valid')}</p>
            <dl className="space-y-3 rounded-md bg-muted/50 p-4">
              {(['format', 'normalized', 'checkDigit', 'isbn10', 'isbn13'] as const).map(key => <div key={key}>
                <dt className="text-sm text-muted-foreground">{key === 'isbn10' ? 'ISBN-10' : key === 'isbn13' ? 'ISBN-13' : t(key)}</dt>
                <dd className="break-words font-mono text-sm" data-testid={`isbn-${key}`}>
                  {result[key] === null ? <span>{t('unavailable')}</span> : <bdi dir="ltr">{result[key]}</bdi>}
                </dd>
              </div>)}
            </dl>
            {result.isbn10 === null && <p className="text-sm text-muted-foreground">{t('no10')}</p>}
            <Output key={summary} value={summary} filename="isbn.txt" label={t('output')} />
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
