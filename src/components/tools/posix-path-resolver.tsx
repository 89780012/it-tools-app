import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { PosixPathError, resolvePosixPaths } from '@/lib/posix-path-resolver'

export function PosixPathResolver() {
  const t = useTranslations('posixPath'), w = useTranslations('workbench')
  const [base, setBase] = useState('/app/src'), [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof resolvePosixPaths>>()
  const [error, setError] = useState<PosixPathError>()
  const baseRef = useRef<HTMLInputElement>(null), inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(resolvePosixPaths(base, input)) }
    catch (caught) {
      if (!(caught instanceof PosixPathError)) throw caught
      setError(caught); (caught.field === 'base' ? baseRef : inputRef).current?.focus()
    }
  }
  const description = (field: string) => `path-${field}-hint${error?.field === field ? ' path-error' : ''}`
  const resultKey = base + '\0' + input
  return <Workbench toolId="posix-path-resolver">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('base')} htmlFor="path-base">
            <Input id="path-base" ref={baseRef} value={base} dir="ltr" spellCheck={false} autoComplete="off" className="font-mono"
              aria-invalid={error?.field === 'base'} aria-describedby={description('base')}
              onChange={event => { setBase(event.target.value); reset() }} />
          </Field>
          <p id="path-base-hint" className="text-sm text-muted-foreground">{t('baseHint')}</p>
          <Field label={t('input')} htmlFor="path-input">
            <Textarea id="path-input" ref={inputRef} value={input} dir="ltr" spellCheck={false} autoComplete="off"
              className="min-h-36 max-h-64 font-mono field-sizing-fixed" aria-invalid={error?.field === 'paths'} aria-describedby={description('paths')}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="path-paths-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="path-error"><ErrorMessage>{error && `${t(`errors.${error.code}`, { limit: error.field === 'base' ? 4096 : 20000 })}${error.line ? ' ' + t('atLine', { line: error.line }) : ''}`}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setBase('/app/src'); setInput('../assets/./logo.svg\nutils//parse.ts\n/etc/nginx/../hosts\n.\n../../../../tmp/'); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setBase(''); setInput(''); reset(); baseRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'scopeHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t('complete', { count: result.paths.length })}</p>
          <div className="rounded-md border p-3 text-sm"><p>{t('normalizedBase')}</p><p dir="ltr" role="region" aria-label={t('normalizedBase')} tabIndex={0} className="mt-1 max-h-32 overflow-auto font-mono [overflow-wrap:anywhere]">{result.base}</p></div>
          <p className="text-sm text-muted-foreground">{t('tableHint')}</p>
          <div role="region" aria-label={t('table')} tabIndex={0} className="max-h-72 overflow-auto rounded-md border">
            <table className="w-full table-fixed text-sm">
              <thead className="sticky top-0 bg-muted"><tr>{['original', 'absolute', 'relative'].map(key => <th key={key} scope="col" className="p-2 text-start [overflow-wrap:anywhere]">{t(key)}</th>)}</tr></thead>
              <tbody>{result.paths.map((path, index) => <tr key={index} className="border-t">{[path.original, path.absolute, path.relative].map((value, i) => <td key={i} dir="ltr" className="p-2 align-top font-mono"><div title={value} className="line-clamp-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</div></td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
            <Output key={'a' + resultKey} value={result.paths.map(path => path.absolute).join('\n')} label={t('absoluteOutput')} filename="absolute-paths.txt" />
            <Output key={'r' + resultKey} value={result.paths.map(path => path.relative).join('\n')} label={t('relativeOutput')} filename="relative-paths.txt" />
            <Output key={'j' + resultKey} value={JSON.stringify(result, null, 2)} label={t('json')} filename="posix-paths.json" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
