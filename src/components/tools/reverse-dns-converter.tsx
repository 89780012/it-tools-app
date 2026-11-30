import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { convertReverseDns, ReverseDnsError, type ReverseDnsEntry } from '@/lib/reverse-dns-converter'

export function ReverseDnsConverter() {
  const t = useTranslations('reverseDns'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<ReverseDnsEntry[]>()
  const [error, setError] = useState<ReverseDnsError>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(convertReverseDns(input)) }
    catch (caught) {
      if (!(caught instanceof ReverseDnsError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  return <Workbench toolId="reverse-dns-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="reverse-dns-input">
            <Textarea id="reverse-dns-input" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-64 field-sizing-fixed font-mono" aria-invalid={!!error} aria-describedby={`reverse-dns-hint${error ? ' reverse-dns-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="reverse-dns-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="reverse-dns-error"><ErrorMessage>{error && t(`errors.${error.code}`, { line: error.line })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('192.0.2.1\n2001:db8::1\n8.8.8.8.in-addr.arpa.'); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'normalizationHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={JSON.stringify(result)} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-64">
          <p role="status" className="text-sm">{t('count', { count: result.length })}</p>
          <Output label={t('addresses')} value={result.map(entry => entry.address).join('\n')} filename="ip-addresses.txt" />
          <Output label={t('names')} value={result.map(entry => entry.reverse).join('\n')} filename="reverse-dns.txt" />
          <Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="reverse-dns.json" />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
