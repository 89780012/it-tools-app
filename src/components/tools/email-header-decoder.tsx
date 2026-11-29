import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { decodeEmailHeader, EmailHeaderError } from '@/lib/email-header'

const example = '=?UTF-8?B?5L2g5aW9?=\n =?UTF-8?Q?_=F0=9F=8C=8D?= — =?ISO-8859-1?Q?caf=E9?='
export function EmailHeaderDecoder() {
  const t = useTranslations('emailHeader'), w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof decodeEmailHeader>>()
  const [error, setError] = useState<EmailHeaderError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(decodeEmailHeader(input)) }
    catch (caught) {
      if (!(caught instanceof EmailHeaderError)) throw caught
      setError(caught); inputRef.current?.focus()
    }
  }
  const report = result ? [t('decoded') + ':', result.text, '', t('count', { count: result.words.length }),
    ...result.words.flatMap((word, index) => ['', t('word', { index: index + 1 }),
      `${t('source')}: ${word.source}`, `${t('charset')}: ${word.charset} → ${word.resolvedCharset}`,
      `${t('encoding')}: ${word.encoding}`, `${t('bytes')}: ${word.bytes}`, `${t('decoded')}: ${word.text}`]),
    '', t('scopeHelp')].join('\n') : ''
  return <Workbench toolId="email-header-decoder">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="email-header-input">
            <Textarea id="email-header-input" ref={inputRef} dir="ltr" spellCheck={false}
              className="min-h-40 font-mono field-sizing-fixed" value={input}
              aria-invalid={!!error} aria-describedby="email-header-hint email-header-error"
              placeholder="=?UTF-8?Q?Hello_world?="
              onChange={event => { setInput(event.target.value); reset() }} />
            <p id="email-header-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          </Field>
          <div id="email-header-error"><ErrorMessage>{error && t(`errors.${error.code}`, { word: error.word })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(example); reset(); inputRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'charsetHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <p aria-live="polite" data-testid="email-header-count" className="text-sm text-muted-foreground">{result ? t('count', { count: result.words.length }) : t('empty')}</p>
        {result && <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
          <Output key={result.text} value={result.text} dir="auto" allowEmpty label={t('decoded')} filename="decoded-email-header.txt" />
          <Output key={report} value={report} dir="auto" label={t('report')} filename="email-header-report.txt" />
        </div>}
      </Panel>
    </div>
  </Workbench>
}
