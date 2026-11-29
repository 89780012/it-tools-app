import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { analyzeHttpRange, HTTP_RANGE_EXAMPLE, HttpRangeError, type HttpRangeResult } from '@/lib/http-range';

export function HttpRangeParser() {
  const t = useTranslations('httpRange'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [size, setSize] = useState('');
  const [result, setResult] = useState<HttpRangeResult>(), [error, setError] = useState<HttpRangeError>();
  const ref = useRef<HTMLTextAreaElement>(null), sizeRef = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(analyzeHttpRange(input, size)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof HttpRangeError)) throw caught;
      setResult(undefined); setError(caught);
      (caught.code === 'size' ? sizeRef.current : ref.current)?.focus();
    }
  }
  const summary = result ? JSON.stringify(result, null, 2) : '';
  return <Workbench toolId="http-range-parser">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="range-input">
            <Textarea id="range-input" ref={ref} dir="ltr" spellCheck={false} className="min-h-28 font-mono"
              value={input} onChange={event => { setInput(event.target.value); reset(); }}
              aria-invalid={!!error && error.code !== 'size'} aria-describedby={`range-hint${error && error.code !== 'size' ? ' range-error' : ''}`}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
            <p id="range-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <Field label={t('size')} htmlFor="range-size">
            <Input id="range-size" ref={sizeRef} dir="ltr" inputMode="numeric" autoComplete="off" className="font-mono"
              value={size} onChange={event => { setSize(event.target.value); reset(); }}
              aria-invalid={error?.code === 'size'} aria-describedby={`range-size-hint${error?.code === 'size' ? ' range-error' : ''}`} />
            <p id="range-size-hint" className="text-sm text-muted-foreground">{t('sizeHint')}</p>
          </Field>
          <div id="range-error"><ErrorMessage>{error && t(`errors.${error.code}`, { index: error.index })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(HTTP_RANGE_EXAMPLE); setSize('10000'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); setSize(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('rules')}</p>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p className="font-medium" data-testid="range-status">{t(result.status === 206 ? 'partial' : 'unsatisfiable')}</p>
            <p className="break-words text-sm">{t('total')}: <bdi dir="ltr" data-testid="range-total">{result.selectedBytes}</bdi></p>
            {result.unsatisfied.length > 0 && <p className="text-sm">{t('ignored')}: <bdi dir="ltr" className="break-all">{result.unsatisfied.join(', ')}</bdi></p>}
            {result.contentRange && <p className="break-all font-mono text-sm" dir="ltr" data-testid="range-content">Content-Range: {result.contentRange}</p>}
            {result.ranges.length > 1 && <p className="text-sm text-muted-foreground">{t('multipart')}</p>}
            {result.ranges.map((row, index) => <dl key={index} className="space-y-2 rounded-md border p-3 text-sm" data-testid="range-row">
              <div><dt className="text-muted-foreground">{t('requested')}</dt><dd className="break-all font-mono" dir="ltr">{row.request}</dd></div>
              <div><dt className="text-muted-foreground">{t('resolved')}</dt><dd className="break-all font-mono" dir="ltr">{row.start}–{row.end} ({row.length} B)</dd></div>
              <div><dt className="font-mono" dir="ltr">Content-Range</dt><dd className="break-all font-mono" dir="ltr">{row.contentRange}</dd></div>
            </dl>)}
            <Output key={summary} value={summary} filename="http-ranges.json" label={t('output')} />
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
