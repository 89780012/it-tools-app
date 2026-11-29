import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { parseCookieHeader, CookieParseError } from '@/lib/cookie-parser'

export function CookieParser() {
  const t = useTranslations('cookieParser'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<ReturnType<typeof parseCookieHeader>>()
  const [error, setError] = useState<CookieParseError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(parseCookieHeader(input)) }
    catch (caught) {
      if (!(caught instanceof CookieParseError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  return <Workbench toolId="cookie-parser">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('input')} htmlFor="cookie-input">
            <Textarea id="cookie-input" ref={inputRef} dir="ltr" spellCheck={false} autoComplete="off"
              className="min-h-36 max-h-64 font-mono field-sizing-fixed" value={input}
              aria-invalid={!!error} aria-describedby="cookie-hint cookie-error"
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="cookie-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="cookie-error"><ErrorMessage>{error && `${t(`errors.${error.code}`)}${error.index ? ' ' + t('atPair', { index: error.index }) : ''}`}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('Cookie: session=demo123; theme=dark; tag="a=b"; tag=second; empty='); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'scopeHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t('complete')}</p>
          <dl className="grid grid-cols-2 gap-3">
            {[[t('pairs'), result.pairs.length], [t('duplicates'), result.duplicateNames.length]].map(([label, value]) => <div key={label} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-lg font-semibold">{value}</dd>
            </div>)}
          </dl>
          {!!result.duplicateNames.length && <p className="rounded-md border p-3 text-sm" data-testid="cookie-duplicates">{t('duplicateHelp')}</p>}
          <div role="region" aria-label={t('table')} tabIndex={0} className="max-h-72 overflow-auto rounded-md border">
            <table className="w-full table-fixed text-sm">
              <thead className="sticky top-0 bg-muted"><tr>{['name', 'value', 'quoted'].map(key => <th key={key} scope="col" className="p-2 text-start [overflow-wrap:anywhere]">{t(key)}</th>)}</tr></thead>
              <tbody>{result.pairs.map((pair, index) => <tr key={index} className="border-t">
                <td dir="ltr" className="p-2 font-mono [overflow-wrap:anywhere]">{pair.name}</td>
                <td dir="ltr" className="p-2 font-mono [overflow-wrap:anywhere]">{JSON.stringify(pair.value)}</td>
                <td className="p-2 [overflow-wrap:anywhere]">{t(pair.quoted ? 'yes' : 'no')}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
            <Output key={result.header} value={result.header} label={t('header')} filename="cookie-header.txt" />
            <Output key={JSON.stringify(result.pairs)} value={JSON.stringify(result.pairs, null, 2)} label={t('json')} filename="cookies.json" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
