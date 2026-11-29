import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { checkEtag, EtagError } from '@/lib/etag-checker';

export function EtagChecker() {
  const t = useTranslations('etag'), w = useTranslations('workbench');
  const [current, setCurrent] = useState(''), [header, setHeader] = useState('');
  const [exists, setExists] = useState(true);
  const [condition, setCondition] = useState<'if-match' | 'if-none-match'>('if-none-match');
  const [method, setMethod] = useState<'GET' | 'HEAD' | 'OTHER'>('GET');
  const [result, setResult] = useState<ReturnType<typeof checkEtag>>();
  const [error, setError] = useState<EtagError>();
  const currentRef = useRef<HTMLInputElement>(null), headerRef = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(checkEtag(current, header, condition, method, exists)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof EtagError)) throw caught;
      reset(); setError(caught);
      (caught.code === 'current' ? currentRef : headerRef).current?.focus();
    }
  }
  const selectClass = 'h-10 w-full rounded-md border bg-background px-3 text-sm';
  return <Workbench toolId="etag-checker">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <label className="flex items-center gap-2 text-sm"><input id="etag-exists" type="checkbox" checked={exists} onChange={e => { setExists(e.target.checked); reset(); }} />{t('exists')}</label>
          <Field htmlFor="etag-current" label={t('current')}>
            <Input id="etag-current" ref={currentRef} value={current} disabled={!exists} dir="ltr" autoComplete="off" spellCheck={false} aria-invalid={error?.code === 'current'} aria-describedby="etag-hint etag-error" onChange={e => { setCurrent(e.target.value); reset(); }} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="etag-condition" label={t('condition')}><select id="etag-condition" className={selectClass} value={condition} onChange={e => { setCondition(e.target.value as typeof condition); reset(); }}><option value="if-match">If-Match</option><option value="if-none-match">If-None-Match</option></select></Field>
            <Field htmlFor="etag-method" label={t('method')}><select id="etag-method" className={selectClass} value={method} onChange={e => { setMethod(e.target.value as typeof method); reset(); }}><option value="GET">GET</option><option value="HEAD">HEAD</option><option value="OTHER">{t('other')}</option></select></Field>
          </div>
          <Field htmlFor="etag-header" label={t('header')}><Textarea id="etag-header" ref={headerRef} dir="ltr" value={header} className="min-h-32 max-h-64 font-mono" spellCheck={false} aria-invalid={!!error && error.code !== 'current'} aria-describedby="etag-hint etag-error" onChange={e => { setHeader(e.target.value); reset(); }} /></Field>
          <p id="etag-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="etag-error"><ErrorMessage>{error ? t(`errors.${error.code}`) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2"><Button type="submit">{t('run')}</Button><Button type="button" variant="outline" onClick={() => { setExists(true); setCurrent('"release-42"'); setHeader('W/"release-42", "older"'); setCondition('if-none-match'); setMethod('GET'); reset(); currentRef.current?.focus(); }}>{w('example')}</Button><Button type="button" variant="ghost" onClick={() => { setCurrent(''); setHeader(''); setExists(true); setCondition('if-none-match'); setMethod('GET'); reset(); currentRef.current?.focus(); }}>{w('clear')}</Button></div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p><p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}><div aria-live="polite" className="space-y-4">{result ? <>
        <p data-testid="etag-outcome" className="rounded-md border bg-muted/40 p-3 font-medium">{t(result.outcome)}</p>
        <dl className="space-y-3 text-sm"><div><dt className="text-muted-foreground">{t('comparison')}</dt><dd data-testid="etag-comparison">{t(result.comparison)}</dd></div><div><dt className="text-muted-foreground">{t('matched')}</dt><dd data-testid="etag-matched">{t(result.matched ? 'yes' : 'no')}</dd></div></dl>
        <p className="text-sm text-muted-foreground">{t('statusNote')}</p>
        <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">{t('report')}</summary><div className="mt-3 [&_textarea]:max-h-80"><Output key={JSON.stringify(result)} value={JSON.stringify(result, null, 2)} filename="etag-report.json" label={t('report')} /></div></details>
      </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}</div></Panel>
    </div>
  </Workbench>;
}
