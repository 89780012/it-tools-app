import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { inspectQuery, QueryError, QUERY_EXAMPLE, type QueryInspection } from '@/lib/url-query-inspector'

export function UrlQueryInspector() {
  const t = useTranslations('urlQuery'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<QueryInspection>()
  const [error, setError] = useState<QueryError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(inspectQuery(input)) }
    catch (caught) {
      if (!(caught instanceof QueryError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const json = result ? JSON.stringify(result, null, 2) : ''
  const report = result ? result.pairs.map((pair, index) => `${index + 1}. ${pair.key} = ${pair.value}${pair.hasEquals ? '' : ` (${t('flag')})`}`).join('\n') : ''
  return <Workbench toolId="url-query-inspector">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="query-input">
            <Textarea id="query-input" ref={inputRef} value={input} dir="ltr" spellCheck={false} autoComplete="off"
              className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error} aria-describedby={`query-hint${error ? ' query-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="query-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="query-error"><ErrorMessage>{error && t(`errors.${error.code}`, { position: error.position })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(QUERY_EXAMPLE); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'encodingHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div className="space-y-4" data-testid="query-result">
          <p role="status" className="text-sm">{t('count', { count: result.pairs.length })}</p>
          {result.pairs.length ? <div role="region" aria-label={t('table')} tabIndex={0} className="max-h-80 overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
            <table className="w-full table-fixed text-start text-sm"><caption className="sr-only">{t('table')}</caption><thead><tr className="border-b"><th scope="col" className="p-2 text-start">{t('key')}</th><th scope="col" className="p-2 text-start">{t('value')}</th><th scope="col" className="w-24 p-2 text-start">{t('kind')}</th></tr></thead>
              <tbody>{result.pairs.map((pair, index) => <tr key={index} className="border-b last:border-0 align-top"><td dir="auto" className="break-all p-2 font-mono">{pair.key}</td><td dir="auto" className="break-all p-2 font-mono">{pair.value}</td><td className="p-2">{pair.hasEquals ? t('assignment') : t('flag')}</td></tr>)}</tbody>
            </table>
          </div> : <p className="text-sm text-muted-foreground">{t('noPairs')}</p>}
          <Output label={t('normalized')} value={result.normalized ? `?${result.normalized}` : ''} filename="query-string.txt" allowEmpty />
          <Output label={t('report')} value={report} filename="query-parameters.txt" allowEmpty dir="auto" />
          <Output label={t('json')} value={json} filename="query-string.json" allowEmpty />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
