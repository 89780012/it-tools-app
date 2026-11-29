import { Fragment, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { sortDependencies, DependencyError, DEPENDENCY_EXAMPLE, type DependencyResult } from '@/lib/dependency-sorter';

export function DependencySorter() {
  const t = useTranslations('dependency'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [result, setResult] = useState<DependencyResult>();
  const [error, setError] = useState<DependencyError>();
  const ref = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(sortDependencies(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof DependencyError)) throw caught;
      setResult(undefined); setError(caught); ref.current?.focus();
    }
  }
  return <Workbench toolId="dependency-sorter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field htmlFor="dependency-input" label={t('input')}>
            <Textarea id="dependency-input" ref={ref} dir="ltr" value={input} className="min-h-64 max-h-96 font-mono" spellCheck={false} aria-invalid={!!error} aria-describedby="dependency-hint dependency-error" onChange={e => { setInput(e.target.value); reset(); }} />
          </Field>
          <p id="dependency-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="dependency-error"><ErrorMessage>{error ? <>{t(`errors.${error.code}`)}{error.detail && <code dir="ltr" className="mt-2 block break-all">{error.detail}</code>}</> : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(DEPENDENCY_EXAMPLE); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('help')}</p>
        <p className="text-sm text-muted-foreground">{t('limits')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <p data-testid="dependency-status" className="rounded-md border bg-muted/40 p-3 font-medium">{t(result.cycle ? 'cyclic' : 'success')}</p>
            <p className="text-sm">{t('counts', { nodes: result.nodes, edges: result.edges })}</p>
            {result.cycle ? <div><h2 className="mb-2 text-sm font-medium">{t('cycle')}</h2><pre data-testid="dependency-cycle" dir="ltr" tabIndex={0} className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border p-3 text-sm">{result.cycle.map((name, index) => <Fragment key={index}>{index > 0 ? ' → ' : ''}<bdi>{JSON.stringify(name)}</bdi></Fragment>)}</pre><p className="mt-2 text-sm text-muted-foreground">{t('cycleHelp')}</p></div> : <>
              <h2 className="text-sm font-medium">{t('order')}</h2>
              <ol data-testid="dependency-order" dir="ltr" tabIndex={0} aria-label={t('order')} className="max-h-64 list-inside list-decimal overflow-auto rounded-md border p-3 font-mono text-sm">{result.order!.map(name => <li key={name} className="whitespace-pre-wrap break-all"><bdi>{name}</bdi></li>)}</ol>
              <h2 className="text-sm font-medium">{t('layers')}</h2>
              <ol data-testid="dependency-layers" tabIndex={0} aria-label={t('layers')} className="max-h-64 space-y-2 overflow-auto rounded-md border p-3 text-sm">{result.layers!.map((layer, index) => <li key={index}><span className="font-medium">{t('layer', { number: index + 1 })}</span><pre dir="ltr" className="whitespace-pre-wrap break-all font-mono">[{layer.map((name, position) => <Fragment key={name}>{position > 0 ? ',' : ''}<bdi>{JSON.stringify(name)}</bdi></Fragment>)}]</pre></li>)}</ol>
            </>}
            <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">{t('report')}</summary><p className="mt-3 text-sm text-muted-foreground">{t('reportHelp')}</p><div className="mt-3 [&_textarea]:max-h-80"><Output key={JSON.stringify(result)} value={JSON.stringify(result, null, 2)} filename="dependency-order.json" label={t('report')} /></div></details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
