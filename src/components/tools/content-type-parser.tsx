import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { ContentTypeError, parseContentType } from '@/lib/content-type'

export function ContentTypeParser() {
  const t = useTranslations('contentType'), w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof parseContentType>>()
  const [error, setError] = useState<ContentTypeError>()
  const ref = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(parseContentType(input)) }
    catch (caught) {
      if (!(caught instanceof ContentTypeError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  const values = result ? { mediaType: result.mediaType, type: result.type, subtype: result.subtype, suffix: result.suffix ?? t('none') } : undefined
  const report = result && values ? [
    ...Object.entries(values).map(([key, value]) => `${t(key)}: ${value}`),
    '', `${t('parameters')} (${result.parameters.length}):`,
    ...(result.parameters.length ? result.parameters.map(({ name, value }) => `${name}: ${JSON.stringify(value)}`) : [t('none')]),
    '', t('normalized') + ':', result.normalized, '', t('scopeHelp'),
  ].join('\n') : ''
  return <Workbench toolId="content-type-parser">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('header')} htmlFor="content-type-header">
            <Textarea id="content-type-header" ref={ref} dir="ltr" spellCheck={false} autoComplete="off"
              className="min-h-32 font-mono field-sizing-fixed" value={input} aria-invalid={!!error}
              aria-describedby="content-type-hint content-type-error" placeholder={'application/problem+json; charset="UTF-8"'}
              onChange={event => { setInput(event.target.value); reset() }} />
            <p id="content-type-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="content-type-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('Content-Type: Application/Problem+JSON; Charset="UTF-8"; profile="https://example.com/a;b"'); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'valuesHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result && values ? <>
          <p role="status" className="text-sm">{t('complete', { count: result.parameters.length })}</p>
          <dl className="space-y-3">{Object.entries(values).map(([key, value]) => <div key={key}>
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd data-testid={`content-type-${key}`} dir="ltr" aria-label={t(key)} tabIndex={value.length > 200 ? 0 : undefined}
              className="mt-1 max-h-28 overflow-auto text-sm [overflow-wrap:anywhere]">{value}</dd>
          </div>)}</dl>
          <div className="space-y-2">
            <h2 className="text-sm font-medium">{t('parameters')}</h2>
            {result.parameters.length ? <dl aria-label={t('parameters')} tabIndex={0} className="max-h-80 space-y-2 overflow-auto">{result.parameters.map(({ name, value }) => <div key={name} className="rounded-md border p-2 text-sm [overflow-wrap:anywhere]">
              <dt dir="ltr" className="font-mono font-medium">{name}</dt>
              <dd dir="ltr" className="mt-1 whitespace-pre-wrap">{value || t('emptyValue')}</dd>
            </div>)}</dl> : <p className="text-sm text-muted-foreground">{t('none')}</p>}
          </div>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-64">
            <Output key={result.normalized} value={result.normalized} label={t('normalized')} filename="content-type.txt" />
            <Output key={report} value={report} label={t('report')} filename="content-type-report.txt" dir="auto" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
