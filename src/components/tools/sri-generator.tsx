import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { generateSri, parseSriMetadata, sriTextBytes, SriError, SRI_EXAMPLE, SRI_MAX_BYTES, type SriResult } from '@/lib/sri';

export function SriGenerator() {
  const t = useTranslations('sriGenerator'), w = useTranslations('workbench');
  const [mode, setMode] = useState('text'), [text, setText] = useState(''), [metadata, setMetadata] = useState('');
  const [file, setFile] = useState<File>(), [result, setResult] = useState<SriResult>();
  const [error, setError] = useState<{ code: string; field: string }>(), [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null), metadataRef = useRef<HTMLTextAreaElement>(null), fileRef = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  useEffect(() => () => { revision.current++; }, []);
  function reset() { revision.current++; setResult(undefined); setError(undefined); setBusy(false); }
  function fail(code: string, field: string) {
    setError({ code, field }); setResult(undefined);
    (field === 'metadata' ? metadataRef : field === 'file' ? fileRef : textRef).current?.focus();
  }
  async function run(event: FormEvent) {
    event.preventDefault(); reset();
    const current = revision.current;
    try { parseSriMetadata(metadata); }
    catch (caught) { if (caught instanceof SriError) { fail(caught.code, 'metadata'); return; } throw caught; }
    if (mode === 'file' && !file) { fail('fileRequired', 'file'); return; }
    if (mode === 'file' && file!.size > SRI_MAX_BYTES) { fail('size', 'file'); return; }
    setBusy(true);
    try {
      let bytes: Uint8Array<ArrayBuffer>;
      if (mode === 'file') {
        try { bytes = new Uint8Array(await file!.arrayBuffer()); }
        catch { if (current === revision.current) fail('read', 'file'); return; }
      } else bytes = sriTextBytes(text);
      if (current !== revision.current) return;
      const output = await generateSri(bytes, metadata);
      if (current === revision.current) setResult(output);
    } catch (caught) {
      if (!(caught instanceof SriError)) throw caught;
      if (current === revision.current) fail(caught.code, mode);
    } finally { if (current === revision.current) setBusy(false); }
  }
  function clear() {
    reset(); setText(''); setMetadata(''); setFile(undefined);
    if (fileRef.current) fileRef.current.value = '';
    (mode === 'file' ? fileRef : textRef).current?.focus();
  }
  return <Workbench toolId="sri-generator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4" aria-busy={busy}>
          <Field htmlFor="sri-mode" label={t('mode')}>
            <select id="sri-mode" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={mode} onChange={e => { setMode(e.target.value); setFile(undefined); reset(); }}>
              <option value="text">{t('textMode')}</option><option value="file">{t('fileMode')}</option>
            </select>
          </Field>
          {mode === 'text' ? <Field htmlFor="sri-text" label={t('text')}>
            <Textarea id="sri-text" ref={textRef} dir="ltr" className="min-h-40 font-mono" value={text} spellCheck={false} aria-invalid={error?.field === 'text'} aria-describedby="sri-input-help sri-error" onChange={e => { setText(e.target.value); reset(); }} />
          </Field> : <Field htmlFor="sri-file" label={t('file')}>
            <Input id="sri-file" ref={fileRef} type="file" className="min-w-0" aria-invalid={error?.field === 'file'} aria-describedby="sri-input-help sri-error" onChange={e => { setFile(e.target.files?.[0]); reset(); }} />
          </Field>}
          <p id="sri-input-help" className="text-sm text-muted-foreground">{t('inputHelp')}</p>
          <Field htmlFor="sri-metadata" label={t('metadata')}>
            <Textarea id="sri-metadata" ref={metadataRef} dir="ltr" className="min-h-24 font-mono" value={metadata} spellCheck={false} aria-invalid={error?.field === 'metadata'} aria-describedby="sri-metadata-help sri-error" onChange={e => { setMetadata(e.target.value); reset(); }} />
          </Field>
          <p id="sri-metadata-help" className="text-sm text-muted-foreground">{t('metadataHelp')}</p>
          <div id="sri-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{busy ? t('working') : t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { reset(); setMode('text'); setText(SRI_EXAMPLE); setMetadata(''); setFile(undefined); requestAnimationFrame(() => textRef.current?.focus()); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={clear}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('guide')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">
            <p>{t('help').split(/(crossorigin="anonymous")/).map((part, index) => part === 'crossorigin="anonymous"' ? <bdi key={index} dir="ltr">{part}</bdi> : part)}</p>
            <p>{t('strongestHelp')}</p>
          </div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div className="space-y-4" aria-live="polite" aria-busy={busy}>
          {result ? <div className="space-y-4" data-testid="sri-result">
            <p>{t('bytes')}: <span dir="ltr" className="inline-block font-mono" data-testid="sri-bytes">{result.bytes}</span></p>
            {result.verification && <div className="space-y-2 rounded-md border p-3">
              <p data-testid="sri-verdict" className="font-medium">{t(result.verification.matches ? 'match' : 'mismatch')}</p>
              <p>{t('strongest')}: <span data-testid="sri-strongest" dir="ltr" className="inline-block font-mono">{result.verification.algorithm}</span></p>
            </div>}
            <Output key={result.tokens[0].integrity + metadata} label={t('output')} value={result.tokens.map(token => token.integrity).join('\n')} filename="integrity.txt" />
          </div> : <p className="text-sm text-muted-foreground">{busy ? t('working') : t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
