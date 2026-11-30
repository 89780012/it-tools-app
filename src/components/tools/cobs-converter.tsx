import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { convertCobs, CobsError, type CobsMode } from '@/lib/cobs-converter'

export function CobsConverter() {
  const t = useTranslations('cobs'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [mode, setMode] = useState<CobsMode>('encode')
  const [result, setResult] = useState<ReturnType<typeof convertCobs>>(), [error, setError] = useState<CobsError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(convertCobs(input, mode)) }
    catch (caught) {
      if (!(caught instanceof CobsError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  return <Workbench toolId="cobs-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="cobs-mode">
            <select id="cobs-mode" value={mode} className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              onChange={event => { setMode(event.target.value as CobsMode); reset() }}>
              <option value="encode">{t('encode')}</option><option value="decode">{t('decode')}</option>
            </select>
          </Field>
          <Field label={t(mode === 'encode' ? 'payload' : 'packet')} htmlFor="cobs-input">
            <Textarea id="cobs-input" ref={inputRef} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error}
              aria-describedby={`cobs-hint${error ? ' cobs-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="cobs-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="cobs-error"><ErrorMessage>{error && t(`errors.${error.code}`, { limit: error.limit })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'encode' ? '11 22 00 33 00 00 44' : '03 11 22 02 33 01 02 44'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'boundaryHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={`${mode}:${result.hex}`} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-64">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">{t('counts', { input: result.inputBytes, output: result.outputBytes })}</p>
          <Output label={t(mode === 'encode' ? 'encoded' : 'decoded')} value={result.hex} filename={`cobs-${mode}.txt`} allowEmpty />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
