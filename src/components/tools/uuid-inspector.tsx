import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { inspectUuid, UuidError, UUID_EXAMPLE, type UuidInfo } from '@/lib/uuid-inspector';

export function UuidInspector() {
  const t = useTranslations('uuidInspector'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [result, setResult] = useState<UuidInfo>();
  const [error, setError] = useState<UuidError>();
  const ref = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(inspectUuid(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof UuidError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  const rows: [string, string][] = result ? [
    ['canonical', result.canonical], ['compact', result.compact], ['urn', result.urn],
    ['kind', t(`kinds.${result.kind}`)],
    ['variant', t(`variants.${result.variant}`)],
    ['version', result.kind !== 'standard' || result.variant !== 'rfc' ? t('notApplicable') : `${result.version} — ${t(`versions.${result.version >= 1 && result.version <= 8 ? `v${result.version}` : 'unknown'}`)}`],
    ...(result.timestamp ? [['utc', result.timestamp.iso], ['unix', result.timestamp.unixMilliseconds], ...(result.timestamp.ticks ? [['ticks', result.timestamp.ticks]] : [])] as [string, string][] : []),
    ...(result.node ? [['sequence', String(result.clockSequence)], ['node', result.node]] as [string, string][] : []),
  ] : [];
  const report = rows.map(([key, value]) => `${t(key)}: ${value}`).join('\n');
  return <Workbench toolId="uuid-inspector">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field htmlFor="uuid-input" label={t('input')}>
            <Input id="uuid-input" ref={ref} dir="ltr" value={input} autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby="uuid-hint uuid-error" onChange={e => { setInput(e.target.value); reset(); }} />
          </Field>
          <p id="uuid-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="uuid-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(UUID_EXAMPLE); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('timeHelp')}</p>
        <p className="text-sm text-muted-foreground">{t('nodeHelp')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <dl className="space-y-3" data-testid="uuid-result">{rows.map(([key, value]) => <div key={key}>
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`uuid-${key}`} className="break-all font-mono text-sm" dir={['kind', 'variant', 'version'].includes(key) ? undefined : 'ltr'}>{value}</dd>
            </div>)}</dl>
            {!result.timestamp && <p className="text-sm text-muted-foreground">{t('noTime')}</p>}
            <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">{t('report')}</summary><div className="mt-3 [&_textarea]:max-h-80"><Output key={report} value={report} filename="uuid-report.txt" label={t('report')} /></div></details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
