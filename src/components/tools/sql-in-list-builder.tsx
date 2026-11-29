import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { buildSqlInList, defaultSqlInOptions, SqlInError, type SqlInOptions } from '@/lib/sql-in-list'

export function SqlInListBuilder() {
  const t = useTranslations('sqlIn'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [options, setOptions] = useState({ ...defaultSqlInOptions })
  const [result, setResult] = useState<ReturnType<typeof buildSqlInList>>()
  const [error, setError] = useState<SqlInError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  const change = (patch: Partial<SqlInOptions>) => { setOptions(previous => ({ ...previous, ...patch })); reset() }
  function run(event: FormEvent) {
    event.preventDefault()
    try { setResult(buildSqlInList(input, options)); setError(undefined) }
    catch (caught) {
      if (!(caught instanceof SqlInError)) throw caught
      setResult(undefined); setError(caught); inputRef.current?.focus()
    }
  }
  const selectClass = 'h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm'
  return <Workbench toolId="sql-in-list-builder">
    <div className="grid items-start gap-4 lg:grid-cols-2 [&_textarea]:field-sizing-fixed">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('type')} htmlFor="sql-in-type"><select id="sql-in-type" className={selectClass} value={options.type} onChange={e => change({ type: e.target.value as SqlInOptions['type'] })}><option value="text">{t('text')}</option><option value="number">{t('number')}</option></select></Field>
            <Field label={t('dialect')} htmlFor="sql-in-dialect"><select id="sql-in-dialect" className={selectClass} disabled={options.type === 'number'} value={options.dialect} onChange={e => change({ dialect: e.target.value as SqlInOptions['dialect'] })}><option value="postgres">PostgreSQL</option><option value="mysql">MySQL</option><option value="sqlite">SQLite</option><option value="sqlserver">SQL Server</option></select></Field>
          </div>
          <Field label={t('values')} htmlFor="sql-in-values"><Textarea id="sql-in-values" ref={inputRef} value={input} dir="ltr" spellCheck={false} className="min-h-36 max-h-64 font-mono" aria-invalid={!!error} aria-describedby="sql-in-hint sql-in-error" onChange={e => { setInput(e.target.value); reset() }} /></Field>
          <p id="sql-in-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {(['trim', 'skipEmpty', 'deduplicate'] as const).map(key => <label key={key} className="flex items-center gap-2 text-sm"><input id={`sql-in-${key}`} type="checkbox" checked={options[key]} onChange={e => change({ [key]: e.target.checked })} />{t(key)}</label>)}
          </div>
          <div id="sql-in-error"><ErrorMessage>{error ? t(`errors.${error.code}`, { line: error.line }) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(options.type === 'number' ? '9007199254740993\n42\n42\n-1.25e2' : "O'Brien\n用户\nC:\\reports\nO'Brien"); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); setOptions({ ...defaultSqlInOptions }); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('helpTitle')}</summary><div className="mt-3 space-y-3 text-muted-foreground"><p>{t('help')}</p><p>{t('dialectHelp')}</p><p>{t('scope')}</p></div></details>
      </Panel>
      <Panel title={w('result')}><div aria-live="polite" className="space-y-4">{result ? <>
        <p data-testid="sql-in-counts" className="text-sm">{t('counts', result)}</p>
        <div className="[&_textarea]:max-h-80"><Output key={result.sql} value={result.sql} filename="in-list.sql" label={t('output')} /></div>
      </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}</div></Panel>
    </div>
  </Workbench>
}
