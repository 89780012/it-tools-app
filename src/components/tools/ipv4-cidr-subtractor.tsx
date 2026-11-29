import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { CidrSubtractionError, subtractIpv4Cidrs } from '@/lib/ipv4-cidr-subtractor'

export function Ipv4CidrSubtractor() {
  const t = useTranslations('cidrSubtract'), w = useTranslations('workbench')
  const [base, setBase] = useState(''), [exclude, setExclude] = useState('')
  const [result, setResult] = useState<ReturnType<typeof subtractIpv4Cidrs>>()
  const [error, setError] = useState<CidrSubtractionError>()
  const baseRef = useRef<HTMLTextAreaElement>(null), excludeRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(subtractIpv4Cidrs(base, exclude)) }
    catch (caught) {
      if (!(caught instanceof CidrSubtractionError)) throw caught
      setError(caught); (caught.field === 'base' ? baseRef : excludeRef).current?.focus()
    }
  }
  const stats = result ? { baseCount: result.baseCount, removedCount: result.removedCount, remainingCount: result.remainingCount, blockCount: result.blockCount, normalizedCount: result.normalizedCount } : undefined
  const report = result && stats ? [
    ...Object.entries(stats).map(([key, value]) => `${t(key)}: ${value}`), '', t('output') + ':',
    result.output || t('none'), '', t('formatHelp'), t('scopeHelp'),
  ].join('\n') : ''
  return <Workbench toolId="ipv4-cidr-subtractor">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          {(['base', 'exclude'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`cidr-${field}`}>
            <Textarea id={`cidr-${field}`} ref={field === 'base' ? baseRef : excludeRef} dir="ltr" spellCheck={false} autoComplete="off"
              className="h-36 min-h-24 max-h-64 font-mono field-sizing-fixed" value={field === 'base' ? base : exclude}
              aria-invalid={error?.field === field} aria-describedby={`cidr-${field}-hint cidr-${field}-error`}
              placeholder={field === 'base' ? '192.168.0.0/24' : '192.168.0.64/26\n192.168.0.200'}
              onChange={event => { (field === 'base' ? setBase : setExclude)(event.target.value); reset() }} />
            <p id={`cidr-${field}-hint`} className="text-sm text-muted-foreground">{t(field === 'base' ? 'hint' : 'excludeHint')}</p>
            <div id={`cidr-${field}-error`}><ErrorMessage>{error?.field === field && t(`errors.${error.code}`, { line: error.line })}</ErrorMessage></div>
          </Field>)}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setBase('192.168.0.0/24'); setExclude('192.168.0.64/26\n192.168.0.200'); reset(); baseRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setBase(''); setExclude(''); reset(); baseRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result && stats ? <>
          <p role="status" className="text-sm">{t(result.blockCount ? 'complete' : 'none')}</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">{Object.entries(stats).map(([key, value]) => <div key={key}>
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd data-testid={`cidr-${key}`} dir="ltr" className="mt-1 font-mono text-sm">{value}</dd>
          </div>)}</dl>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:h-48 [&_textarea]:min-h-24 [&_textarea]:max-h-64">
            <Output key={result.output} value={result.output} label={t('output')} filename="ipv4-cidr-difference.txt" allowEmpty />
            <Output key={report} value={report} label={t('report')} filename="ipv4-cidr-report.txt" dir="auto" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
