import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { HttpLinkError, parseHttpLink, type HttpLinkResult } from '@/lib/http-link-parser'

export const LINK_EXAMPLE = 'Link: </api/items?page=2>; rel="next"; title="Next, page", </assets/app.css>; rel="preload"; as=style; crossorigin'

export function HttpLinkParser() {
  const t = useTranslations('httpLink'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<HttpLinkResult>()
  const [error, setError] = useState<HttpLinkError>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(parseHttpLink(input)) }
    catch (caught) {
      if (!(caught instanceof HttpLinkError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  return <Workbench toolId="http-link-parser">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('header')} htmlFor="link-header">
            <Textarea id="link-header" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-48 field-sizing-fixed font-mono" aria-invalid={!!error} aria-describedby={`link-hint${error ? ' link-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="link-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="link-error"><ErrorMessage>{error && t(`errors.${error.code}`, { position: error.position })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(LINK_EXAMPLE); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'valuesHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={JSON.stringify(result)} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-64">
          <p role="status" className="text-sm">{t('count', { count: result.links.length })}</p>
          <div role="region" aria-label={t('links')} tabIndex={0} className="max-h-80 overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
            <table className="w-full table-fixed text-start text-sm">
              <caption className="sr-only">{t('links')}</caption>
              <thead><tr className="border-b"><th scope="col" className="w-3/5 p-2 text-start">{t('target')}</th><th scope="col" className="p-2 text-start">{t('relation')}</th></tr></thead>
              <tbody>{result.links.map((link, index) => <tr key={index} className="border-b last:border-0 align-top">
                <td className="p-2 [overflow-wrap:anywhere]"><span dir={link.target ? 'ltr' : 'auto'} className="block font-mono">{link.target || t('emptyTarget')}</span></td>
                <td className="p-2 [overflow-wrap:anywhere]"><span dir="auto" className="block">{(link.parameters.find(p => p.name === 'rel')?.value ?? t('none')) || t('emptyValue')}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
          <Output label={t('normalized')} value={result.normalized} filename="link-header.txt" />
          <Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="link-header.json" />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
