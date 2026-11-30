import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { inspectUlids, UlidError, type UlidRecord } from '@/lib/ulid-inspector'

export function UlidInspector() {
  const t = useTranslations('ulid'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [format, setFormat] = useState('report')
  const [result, setResult] = useState<UlidRecord[]>(), [error, setError] = useState<UlidError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(inspectUlids(input)) }
    catch (caught) {
      if (!(caught instanceof UlidError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const output = !result ? '' : format === 'json' ? JSON.stringify(result, null, 2)
    : format === 'normalized' ? result.map(row => row.ulid).join('\n')
    : result.map(row => `${t('line', { line: row.line })}: ${row.ulid}\n${t('utc')}: ${row.utc}\n${t('timestamp')}: ${row.timestampMs}\n${t('randomness')}: ${row.randomnessHex}\n${t('hex')}: ${row.hex}`).join('\n\n')
  return <Workbench toolId="ulid-inspector">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="ulid-input">
            <Textarea id="ulid-input" ref={inputRef} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error}
              aria-describedby={`ulid-hint${error ? ' ulid-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="ulid-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="ulid-error"><ErrorMessage>{error && t(`errors.${error.code}`, { line: error.line })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('01ARZ3NDEKTSV4RRFFQ69G5FAV\n00000000000000000000000000'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'boundaryHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-64">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">{t('count', { count: result.length })}</p>
          <Field label={t('outputFormat')} htmlFor="ulid-format">
            <select id="ulid-format" value={format} onChange={event => setFormat(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
              {['report', 'normalized', 'json'].map(value => <option key={value} value={value}>{t(value)}</option>)}
            </select>
          </Field>
          <Output key={`${format}:${output}`} label={t(format)} value={output} filename={`ulid-${format}.${format === 'json' ? 'json' : 'txt'}`} />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
