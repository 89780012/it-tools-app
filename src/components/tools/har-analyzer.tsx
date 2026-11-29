import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { analyzeHar, HarError, HAR_EXAMPLE, HAR_MAX_INPUT, type HarAnalysis } from '@/lib/har-analyzer'

export function HarAnalyzer() {
  const t = useTranslations('har'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<HarAnalysis>()
  const [error, setError] = useState<HarError>(), [loading, setLoading] = useState(false), [loaded, setLoaded] = useState(false)
  const [filter, setFilter] = useState('all'), [page, setPage] = useState(1)
  const inputRef = useRef<HTMLTextAreaElement>(null), fileRef = useRef<HTMLInputElement>(null), revision = useRef(0)
  const fileButtonRef = useRef<HTMLButtonElement>(null)
  const reset = () => { revision.current++; setResult(undefined); setError(undefined); setLoading(false); setLoaded(false); setPage(1); setFilter('all') }
  const replace = (value: string) => { reset(); setInput(value); inputRef.current?.focus() }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(analyzeHar(input)) }
    catch (caught) {
      if (!(caught instanceof HarError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  async function readFile(file?: File) {
    if (!file) return
    reset(); setInput('')
    const current = revision.current
    if (file.size > HAR_MAX_INPUT) { setError(new HarError('fileSize')); fileButtonRef.current?.focus(); return }
    setLoading(true)
    try {
      // Keep the BOM in the input so pasted text and imported files follow the same parser rules.
      const value = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer())
      if (current !== revision.current) return
      setInput(value); setLoaded(true); inputRef.current?.focus()
    } catch {
      if (current !== revision.current) return
      setError(new HarError('file')); fileButtonRef.current?.focus()
    } finally { if (current === revision.current) setLoading(false) }
  }
  const rows = useMemo(() => result?.requests.filter(row => filter === 'all' || (filter === 'errors' ? row.status >= 400 : row.status === 0))
    .sort((a, b) => b.timeMs - a.timeMs || a.index - b.index) ?? [], [result, filter])
  const pages = Math.max(1, Math.ceil(rows.length / 25))
  const summaryKeys = ['requests', 'hosts', 'httpErrors', 'noResponse', 'knownBodyBytes', 'unknownBodySizes', 'slowestMs'] as const
  const report = result ? [
    ...summaryKeys.map(key => `${t(key)}: ${result.summary[key] ?? t('unknown')}`), '',
    ...result.requests.map(row => `#${row.index} ${row.method} ${row.url}\n${t('status')}: ${row.status} · ${t('time')}: ${row.timeMs} · ${t('body')}: ${row.bodyBytes ?? t('unknown')}`),
  ].join('\n') : ''
  const fileError = error?.code === 'file' || error?.code === 'fileSize'
  return <Workbench toolId="har-analyzer">
    <Panel title={w('input')}>
      <form onSubmit={run} className="space-y-4" aria-busy={loading}>
        <div>
          <Button ref={fileButtonRef} type="button" variant="outline" className="h-auto whitespace-normal text-start" onClick={() => fileRef.current?.click()}
            aria-invalid={fileError} aria-describedby={`har-limits${fileError ? ' har-error' : ''}`}>{t('file')}</Button>
          <input id="har-file" ref={fileRef} type="file" accept=".har,.json,application/json" hidden tabIndex={-1} aria-label={t('file')}
            aria-invalid={fileError} aria-describedby={`har-limits${fileError ? ' har-error' : ''}`}
            onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void readFile(file) }} />
        </div>
        <p id="har-limits" className="text-sm text-muted-foreground">{t('limits')}</p>
        <p role="status" className="text-sm">{loading ? t('loading') : loaded ? t('loaded') : ''}</p>
        <Field label={t('input')} htmlFor="har-input">
          <Textarea id="har-input" ref={inputRef} value={input} dir="ltr" spellCheck={false} className="h-64 min-h-0 field-sizing-fixed font-mono text-sm"
            aria-invalid={!!error && !fileError} aria-describedby={`har-limits har-privacy${error && !fileError ? ' har-error' : ''}`}
            onChange={event => { reset(); setInput(event.target.value) }} />
        </Field>
        <p id="har-privacy" className="text-sm text-muted-foreground">{t('privacy')}</p>
        <div id="har-error"><ErrorMessage>{error && t(`errors.${error.code}`, { index: error.index })}</ErrorMessage></div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={loading}>{t('run')}</Button>
          <Button type="button" variant="outline" onClick={() => replace(HAR_EXAMPLE)}>{w('example')}</Button>
          <Button type="button" variant="ghost" onClick={() => replace('')}>{w('clear')}</Button>
        </div>
      </form>
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
        <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'sizeHelp', 'timeHelp', 'exportHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
      </details>
    </Panel>
    <Panel title={w('result')}>
      {result ? <div className="space-y-4" data-testid="har-result">
        <p role="status" className="text-sm">{t('summary', { count: result.summary.requests })}</p>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {summaryKeys.map(key => <div key={key} className="min-w-0 rounded-md border p-3">
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd dir="auto" className="mt-1 break-all font-mono text-lg" data-testid={`har-${key}`}>{result.summary[key] ?? t('unknown')}</dd>
          </div>)}
        </dl>
        <Field label={t('filter')} htmlFor="har-filter">
          <select id="har-filter" value={filter} className="max-w-full rounded-md border bg-background p-2 text-sm" onChange={event => { setFilter(event.target.value); setPage(1) }}>
            {['all', 'errors', 'unanswered'].map(value => <option key={value} value={value}>{t(value === 'errors' ? 'filterErrors' : value)}</option>)}
          </select>
        </Field>
        <p id="har-table-help" className="text-sm text-muted-foreground">{t('tableHelp')}</p>
        {rows.length ? <div role="region" aria-label={t('table')} aria-describedby="har-table-help" tabIndex={0} className="max-h-[32rem] overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full min-w-[640px] text-start text-sm">
            <caption className="sr-only">{t('table')}</caption>
            <thead className="sticky top-0 bg-muted"><tr>{['index', 'method', 'status', 'time', 'body', 'url'].map(key => <th scope="col" key={key} className="p-3 text-start">{t(key)}</th>)}</tr></thead>
            <tbody>{rows.slice((page - 1) * 25, page * 25).map(row => <tr key={row.index} className="border-t align-top" data-testid="har-row">
              {[row.index, row.method, row.status, row.timeMs, row.bodyBytes ?? t('unknown')].map((value, column) => <td key={column} className="p-3"><bdi>{value}</bdi></td>)}
              <td className="min-w-64 max-w-sm break-all p-3 font-mono" dir="ltr">{row.url}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p>{t('noRows')}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('previous')}</Button>
          <span role="status" className="text-sm">{t('page', { page, pages, count: rows.length })}</span>
          <Button type="button" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t('next')}</Button>
        </div>
        <div key={revision.current} className="grid min-w-0 gap-4 lg:grid-cols-2 [&_textarea]:h-64 [&_textarea]:min-h-0 [&_textarea]:field-sizing-fixed">
          <Output label={t('report')} value={report} filename="har-report.txt" dir="auto" />
          <Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="har-analysis.json" />
        </div>
      </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
    </Panel>
  </Workbench>
}
