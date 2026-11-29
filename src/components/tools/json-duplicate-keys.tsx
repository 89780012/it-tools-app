import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { inspectDuplicateKeys, DuplicateKeyError, DUPLICATE_KEYS_EXAMPLE, type DuplicateKeyResult, type JsonPosition } from '@/lib/json-duplicate-keys'

export function JsonDuplicateKeys() {
  const t = useTranslations('jsonDuplicateKeys'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<DuplicateKeyResult>()
  const [error, setError] = useState<DuplicateKeyError>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(inspectDuplicateKeys(input)) }
    catch (caught) {
      if (!(caught instanceof DuplicateKeyError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  const location = (p: JsonPosition) => t('position', { line: p.line, column: p.column })
  const summary = result ? t(result.duplicateKeyCount ? 'found' : 'clean') : ''
  const report = result ? [summary,
    ...(['duplicateKeyCount', 'extraOccurrences', 'objectCount', 'valueCount'] as const).map(key => `${t(key)}: ${result[key]}`),
    ...result.duplicates.map(group => [
      `${t('key')}: ${JSON.stringify(group.key)}`,
      `${t('pointer')}: ${JSON.stringify(group.pointer)}`,
      `${t('object')}: ${location(group.object)}`,
      `${t('occurrences')}: ${group.occurrences.map(location).join('; ')}`,
    ].join('\n')),
  ].join('\n\n') : ''
  return <Workbench toolId="json-duplicate-keys">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="duplicate-input">
            <Textarea id="duplicate-input" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-72 min-h-72 field-sizing-fixed font-mono" aria-invalid={!!error}
              aria-describedby={`duplicate-hint${error ? ' duplicate-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="duplicate-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="duplicate-error"><ErrorMessage>{error && `${t(`errors.${error.code}`)} ${location(error.position)}`}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(DUPLICATE_KEYS_EXAMPLE); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'positionHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{summary}</p>
          <dl className="grid grid-cols-2 gap-3">
            {(['duplicateKeyCount', 'extraOccurrences', 'objectCount', 'valueCount'] as const).map(key => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="break-words text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`duplicate-${key}`} dir="ltr" className="mt-1 font-mono">{result[key]}</dd>
            </div>)}
          </dl>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:h-80 [&_textarea]:min-h-80 [&_textarea]:max-h-80">
            <Output key={'r' + input} label={t('report')} value={report} filename="duplicate-keys-report.txt" dir="auto" />
            <Output key={'j' + input} label={t('json')} value={JSON.stringify(result, null, 2)} filename="duplicate-keys.json" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
