import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { convertHtmlEntities, HtmlEntityError, type HtmlEntityMode } from '@/lib/html-entity-converter'

export function HtmlEntityConverter() {
  const t = useTranslations('htmlEntity'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [mode, setMode] = useState<HtmlEntityMode>('encode')
  const [result, setResult] = useState<string>(), [error, setError] = useState<HtmlEntityError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(convertHtmlEntities(input, mode)) }
    catch (caught) {
      if (!(caught instanceof HtmlEntityError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  return <Workbench toolId="html-entity-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="entity-mode">
            <select id="entity-mode" value={mode} onChange={event => { setMode(event.target.value as HtmlEntityMode); reset() }} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
              {(['encode', 'decode'] as const).map(value => <option key={value} value={value}>{t(value)}</option>)}
            </select>
          </Field>
          <Field label={t('input')} htmlFor="entity-input">
            <Textarea id="entity-input" ref={inputRef} value={input} dir="auto" autoComplete="off" spellCheck={false}
              className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error}
              aria-describedby={`entity-hint${error ? ' entity-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="entity-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="entity-error"><ErrorMessage>{error && t(`errors.${error.code}`, { position: error.position })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(mode === 'encode' ? '<p title="café">Tom & Jerry 😀</p>' : '&lt;p&gt;Tom &amp; Jerry &#x1F600;&lt;/p&gt;\n&copy; &NotEqualTilde;'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['encodeHelp', 'decodeHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result !== undefined ? <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-64">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">{t('count', { input: input.length, output: result.length })}</p>
          <Output key={`${mode}:${result}`} label={t(mode === 'encode' ? 'encoded' : 'decoded')} value={result} allowEmpty dir={mode === 'encode' ? 'ltr' : 'auto'} filename={`html-entities-${mode}.txt`} />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
