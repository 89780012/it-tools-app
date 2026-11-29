import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { inspectDataUrl, DataUrlError } from '@/lib/data-url'

export function DataUrlParser() {
  const t = useTranslations('dataUrl'), w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof inspectDataUrl>>()
  const [error, setError] = useState<DataUrlError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(inspectDataUrl(input)) }
    catch (caught) {
      if (!(caught instanceof DataUrlError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const values = result ? {
    mediaType: result.mediaType,
    charset: result.charset ?? t('unspecified'),
    encoding: t(result.encoding),
    size: String(result.bytes.length),
  } : undefined
  const report = result && values ? [
    ...Object.entries(values).map(([key, value]) => `${t(key)}: ${value}`),
    `${t('parameters')}:`, ...result.parameters.map(({ name, value }) => `${name}=${value}`),
    result.parameters.length ? '' : t('none'), '', t('textHelp'), t('scopeHelp'),
  ].join('\n') : ''
  function downloadBytes() {
    if (!result) return
    const url = URL.createObjectURL(new Blob([result.bytes], { type: 'application/octet-stream' }))
    const link = document.createElement('a')
    link.href = url; link.download = 'data-url-payload.bin'
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <Workbench toolId="data-url-parser">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run}>
          <Field label={t('input')} htmlFor="data-url-input">
            <Textarea id="data-url-input" ref={inputRef} dir="ltr" spellCheck={false}
              className="min-h-40 font-mono field-sizing-fixed" value={input}
              aria-invalid={!!error} aria-describedby="data-url-hint data-url-error"
              placeholder="data:text/plain;charset=utf-8,Hello%20world%21"
              onChange={event => { setInput(event.target.value); reset() }} />
            <p id="data-url-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="data-url-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput('data:text/plain;charset=utf-8;base64,5L2g5aW9IPCfjI0='); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'textHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite">
          {values ? <dl className="grid grid-cols-2 gap-3">{Object.entries(values).map(([key, value]) => <div key={key} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{t(key)}</dt>
            <dd data-testid={`data-url-${key}`} dir="auto" className="mt-1 text-sm [overflow-wrap:anywhere]">{value}</dd>
          </div>)}</dl> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
        {result && <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-52">
          <Button type="button" variant="outline" onClick={downloadBytes}>{t('downloadBytes')}</Button>
          {result.utf8 === null ? <p role="status" className="text-sm text-muted-foreground">{t('binary')}</p> : <Output key={'text' + result.utf8} value={result.utf8} allowEmpty dir="auto" label={t('text')} filename="data-url-utf8.txt" />}
          <Output key={'hex' + result.hex} value={result.hex} allowEmpty label={t('hex')} filename="data-url-hex.txt" />
          <Output key={'base64' + result.base64} value={result.base64} allowEmpty label={t('base64Output')} filename="data-url-base64.txt" />
          <Output key={report} value={report} dir="auto" label={t('report')} filename="data-url-report.txt" />
        </div>}
      </Panel>
    </div>
  </Workbench>
}
