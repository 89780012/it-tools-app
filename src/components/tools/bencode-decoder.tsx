import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { BENCODE_EXAMPLE, BencodeError, decodeBencode, type BencodeMode, type BencodeResult } from '@/lib/bencode-decoder'

export function BencodeDecoder() {
  const t = useTranslations('bencodeDecoder'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [mode, setMode] = useState<BencodeMode>('utf8')
  const [result, setResult] = useState<BencodeResult>(), [error, setError] = useState<BencodeError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(decodeBencode(input, mode)) }
    catch (caught) {
      if (!(caught instanceof BencodeError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  return <Workbench toolId="bencode-decoder">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="bencode-mode">
            <select id="bencode-mode" className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={mode}
              onChange={event => { setMode(event.target.value as BencodeMode); reset() }}>
              <option value="utf8">{t('utf8')}</option><option value="hex">{t('hex')}</option>
            </select>
          </Field>
          <Field label={t('input')} htmlFor="bencode-input">
            <Textarea id="bencode-input" ref={inputRef} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-52 field-sizing-fixed font-mono" aria-invalid={!!error}
              aria-describedby={`bencode-hint${error ? ' bencode-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="bencode-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="bencode-error"><ErrorMessage>{error && t(`errors.${error.code}`, { offset: error.offset })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => {
              setInput(mode === 'utf8' ? BENCODE_EXAMPLE : Array.from(new TextEncoder().encode(BENCODE_EXAMPLE), b => b.toString(16).padStart(2, '0')).join(' '))
              reset(); inputRef.current?.focus()
            }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['inputHelp', 'formatHelp', 'limitsHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-96">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">{t('summary', { bytes: result.byteLength, count: result.valueCount })}</p>
          <Output key={input + mode} label={t('json')} value={JSON.stringify(result, null, 2)} filename="bencode-decoded.json" />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
