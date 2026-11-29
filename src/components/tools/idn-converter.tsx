import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { convertIdn, IdnError } from '@/lib/idn'

export function IdnConverter() {
  const t = useTranslations('idn'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<ReturnType<typeof convertIdn>>()
  const [error, setError] = useState<IdnError>(), [format, setFormat] = useState('ascii')
  const ref = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault()
    try { setResult(convertIdn(input)); setError(undefined) }
    catch (caught) {
      if (!(caught instanceof IdnError)) throw caught
      setResult(undefined); setError(caught); ref.current?.focus()
    }
  }
  const report = result ? [
    `${t('ascii')}: ${result.ascii}`, `${t('unicode')}: ${result.unicode}`,
    t('counts', { labels: result.labels.length, bytes: result.bytes }),
    `${t('root')}: ${t(result.trailingDot ? 'yes' : 'no')}`,
    ...result.labels.map((label, index) => `${index + 1}. ${label.ascii} → ${label.unicode} (${t('bytes', { count: label.bytes })})`),
  ].join('\n') : ''
  const value = result ? format === 'report' ? report : format === 'unicode' ? result.unicode : result.ascii : ''
  return <Workbench toolId="idn-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2 [&_textarea]:field-sizing-fixed">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="idn-input"><Input id="idn-input" ref={ref} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} value={input} aria-invalid={!!error} aria-describedby="idn-hint idn-error" onChange={e => { setInput(e.target.value); reset() }} /></Field>
          <p id="idn-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="idn-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('www.bücher.例え'); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); setFormat('ascii'); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('helpTitle')}</summary><div className="mt-3 space-y-3 text-muted-foreground"><p>{t('help')}</p><p>{t('limits')}</p></div></details>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div className="space-y-4" aria-live="polite">{result ? <>
          <dl className="space-y-3" data-testid="idn-result">{(['ascii', 'unicode'] as const).map(key => <div key={key}><dt className="text-sm text-muted-foreground">{t(key)}</dt><dd data-testid={`idn-${key}`} dir="ltr" className="break-all font-mono text-sm [unicode-bidi:isolate]">{result[key]}</dd></div>)}</dl>
          <p className="text-sm" data-testid="idn-counts">{t('counts', { labels: result.labels.length, bytes: result.bytes })}</p>
          <p className="text-sm">{t('root')}: {t(result.trailingDot ? 'yes' : 'no')}</p>
          <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('labels')}</summary><ol className="mt-3 max-h-64 space-y-3 overflow-auto" data-testid="idn-labels">{result.labels.map((label, index) => <li key={index} className="space-y-1 rounded border p-2"><p dir="ltr" className="break-all font-mono">{index + 1}. {label.ascii} → {label.unicode}</p><p className="text-muted-foreground">{t('bytes', { count: label.bytes })}</p></li>)}</ol></details>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}</div>
        {result && <>
          <Field label={t('export')} htmlFor="idn-export"><select id="idn-export" className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={format} onChange={e => setFormat(e.target.value)}>{['ascii', 'unicode', 'report'].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
          <div className="[&_textarea]:min-h-24 [&_textarea]:max-h-64"><Output key={value} value={value} filename={format === 'report' ? 'idn-report.txt' : 'domain.txt'} label={t(format)} /></div>
        </>}
      </Panel>
    </div>
  </Workbench>
}
