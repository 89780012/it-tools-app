import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { convertAscii85, Ascii85Error, type Ascii85Mode, type Ascii85Format } from '@/lib/ascii85-converter'

export function Ascii85Converter() {
  const t = useTranslations('ascii85'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [mode, setMode] = useState<Ascii85Mode>('encode')
  const [format, setFormat] = useState<Ascii85Format>('utf8')
  const [result, setResult] = useState<string>(), [error, setError] = useState<Ascii85Error>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(convertAscii85(input, mode, format)) }
    catch (caught) {
      if (!(caught instanceof Ascii85Error)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  return <Workbench toolId="ascii85-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('mode')} htmlFor="a85-mode">
              <select id="a85-mode" className="h-10 w-full rounded-md border bg-background px-3" value={mode} onChange={event => { setMode(event.target.value as Ascii85Mode); reset() }}>
                {(['encode', 'decode'] as const).map(key => <option key={key} value={key}>{t(key)}</option>)}
              </select>
            </Field>
            <Field label={t('format')} htmlFor="a85-format">
              <select id="a85-format" className="h-10 w-full rounded-md border bg-background px-3" value={format} onChange={event => { setFormat(event.target.value as Ascii85Format); reset() }}>
                {(['utf8', 'hex'] as const).map(key => <option key={key} value={key}>{t(key)}</option>)}
              </select>
            </Field>
          </div>
          <Field label={t(mode === 'encode' ? 'source' : 'encoded')} htmlFor="a85-input">
            <Textarea id="a85-input" ref={inputRef} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-52 field-sizing-fixed font-mono" aria-invalid={!!error} aria-describedby={`a85-hint${error ? ' a85-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="a85-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="a85-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'decode' ? '<~87cURD]j7BEbo80~>' : format === 'hex' ? '48656c6c6f20776f726c6421' : 'Hello world!'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'inputHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result !== undefined ? <div key={`${mode}-${format}-${result}`} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:h-64">
          <p role="status" className="text-sm text-muted-foreground">{t('done', { count: result.length })}</p>
          <Output label={t('output')} value={result} allowEmpty filename={mode === 'encode' ? 'encoded.a85' : format === 'hex' ? 'decoded.hex' : 'decoded.txt'} />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
