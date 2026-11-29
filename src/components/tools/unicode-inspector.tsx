import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { inspectUnicode, UnicodeInspectionError, unicodeColumns, unicodeReport } from '@/lib/unicode-inspector'

export function UnicodeInspector() {
  const t = useTranslations('unicodeInspector'), w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof inspectUnicode>>()
  const [error, setError] = useState<UnicodeInspectionError>()
  const [page, setPage] = useState(1)
  const inputRef = useRef<HTMLTextAreaElement>(null), tableRef = useRef<HTMLDivElement>(null)
  const focusTable = useRef(false)
  useEffect(() => {
    const table = tableRef.current
    if (table) {
      table.scrollTop = 0
      if (focusTable.current) table.focus({ preventScroll: true })
    }
    focusTable.current = false
  }, [page, result])
  const reset = () => { setResult(undefined); setError(undefined); setPage(1) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(inspectUnicode(input)) }
    catch (caught) {
      if (!(caught instanceof UnicodeInspectionError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const report = result ? unicodeReport(result, t) : ''
  const pages = Math.ceil((result?.rows.length ?? 0) / 50)
  const move = (next: number) => { focusTable.current = true; setPage(next) }
  return <Workbench toolId="unicode-inspector">
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('input')} htmlFor="unicode-input">
            <Textarea id="unicode-input" ref={inputRef} dir="auto" spellCheck={false} autoComplete="off"
              className="min-h-40 max-h-80 field-sizing-fixed" value={input}
              aria-invalid={!!error} aria-describedby="unicode-hint unicode-error"
              onChange={event => { setInput(event.target.value); reset() }} />
            <p id="unicode-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="unicode-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('Aé e\u0301 👩\u200D💻\n\u00A0\u200B'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['encodingHelp', 'displayHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" data-testid="unicode-summary" className="text-sm">{t('summary', { points: result.codePoints, units: result.codeUnits, bytes: result.bytes })}</p>
          {/* A new scroll container cancels any in-flight keyboard scrolling from
              the previous page, which can otherwise overwrite scrollTop = 0. */}
          <div key={page} ref={tableRef} tabIndex={0} role="region" aria-label={t('table')} className="max-h-96 overflow-auto rounded-md border [overflow-anchor:none] focus-visible:outline-2 focus-visible:outline-ring">
            <table className="w-full text-start text-xs" data-testid="unicode-table">
              <caption className="sr-only">{t('table')}</caption>
              <thead className="sticky top-0 bg-muted"><tr>{unicodeColumns.map(key => <th key={key} scope="col" className="p-2 text-start">{t(`columns.${key}`)}</th>)}</tr></thead>
              <tbody>{result.rows.slice((page - 1) * 50, page * 50).map(row => <tr key={row.index} className="border-t">
                {unicodeColumns.map(key => <td key={key} className="whitespace-nowrap p-2"><bdi dir={key === 'kind' ? 'auto' : 'ltr'} className={key === 'kind' ? '' : 'font-mono'}>{key === 'kind' ? t(`kinds.${row.kind}`) : row[key]}</bdi></td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <nav aria-label={t('pagination')} className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={page === 1} onClick={() => move(page - 1)}>{t('previous')}</Button>
            <span role="status" className="text-xs">{t('page', { page, pages })}</span>
            <Button type="button" variant="outline" disabled={page === pages} onClick={() => move(page + 1)}>{t('next')}</Button>
          </nav>
          <div className="[&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
            <Output key={report} value={report} label={t('report')} filename="unicode-report.tsv" dir="auto" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
