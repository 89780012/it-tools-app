import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Workbench, Panel, Field, Output, ErrorMessage } from './workbench';
import { parseMacAddress, MacError, type MacResult, type MacFormat } from '@/lib/mac-address';

// Isolate address examples from surrounding RTL text, including wrapped lines.
const addressExample = /^(?:00:1A:2B:3C:4D:5E|00-1A-2B-3C-4D-5E|001A\.2B3C\.4D5E|001A2B3C4D5E)$/;
function addressHint(text: string) {
  return text.split(/(00:1A:2B:3C:4D:5E|00-1A-2B-3C-4D-5E|001A\.2B3C\.4D5E|001A2B3C4D5E)/).map((part, index) =>
    addressExample.test(part) ? <bdi key={index} dir="ltr">{part}</bdi> : part);
}

export function MacAddressConverter() {
  const t = useTranslations('mac'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [result, setResult] = useState<MacResult>();
  const [error, setError] = useState<MacError>(), [format, setFormat] = useState<MacFormat>('colon');
  const [letterCase, setLetterCase] = useState('lower');
  const ref = useRef<HTMLInputElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(parseMacAddress(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof MacError)) throw caught;
      setError(caught); setResult(undefined); ref.current?.focus();
    }
  }
  const value = result ? (letterCase === 'upper' ? result.formats[format].toUpperCase() : result.formats[format]) : '';
  return <Workbench toolId="mac-address-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="mac-input">
            <Input id="mac-input" ref={ref} dir="ltr" className="font-mono" autoComplete="off" autoCapitalize="off" spellCheck={false}
              value={input} onChange={event => { setInput(event.target.value); reset(); }}
              aria-invalid={!!error} aria-describedby={`mac-hint${error ? ' mac-error' : ''}`}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
            <p id="mac-hint" className="text-sm text-muted-foreground">{addressHint(t('hint'))}</p>
          </Field>
          <div id="mac-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('00:1A:2B:3C:4D:5E'); reset(); ref.current?.focus(); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <Field label={t('format')} htmlFor="mac-format">
          <select id="mac-format" value={format} onChange={event => setFormat(event.target.value as MacFormat)} className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm">
            {(['colon', 'hyphen', 'dotted', 'plain', 'eui64'] as const).map(key => <option key={key} value={key}>{t(key)}</option>)}
          </select>
        </Field>
        <Field label={t('letterCase')} htmlFor="mac-case">
          <select id="mac-case" value={letterCase} onChange={event => setLetterCase(event.target.value)} className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm">
            <option value="lower">{t('lower')}</option><option value="upper">{t('upper')}</option>
          </select>
        </Field>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <p className="text-sm text-muted-foreground">{t('euiHelp')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <Output key={`${value}:${input}`} value={value} label={t('output')} filename={format === 'eui64' ? 'modified-eui64.txt' : 'mac-address.txt'} />
            <dl className="space-y-3 text-sm" data-testid="mac-properties">
              {[
                ['addressType', t(result.multicast ? 'multicast' : 'unicast')],
                ['administration', t(result.local ? 'local' : 'global')],
                ['special', t(result.special)],
                ['firstByte', result.firstByteBits],
              ].map(([key, text]) => <div key={key} className="grid gap-1 border-b pb-2 sm:grid-cols-2"><dt className="font-medium">{t(key)}</dt><dd className="break-words" dir={key === 'firstByte' ? 'ltr' : undefined}>{text}</dd></div>)}
            </dl>
            <p className="text-sm text-muted-foreground">{t('bitHelp')}</p>
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
