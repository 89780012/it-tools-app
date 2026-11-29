import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { buildMailto, MailtoError, mailtoLimits, type MailtoInput, type MailtoField } from '@/lib/mailto'

const empty: MailtoInput = { to: '', cc: '', bcc: '', subject: '', body: '' }
export function MailtoLinkBuilder() {
  const t = useTranslations('mailtoBuilder'), w = useTranslations('workbench')
  const [input, setInput] = useState<MailtoInput>(empty)
  const [result, setResult] = useState<ReturnType<typeof buildMailto>>()
  const [error, setError] = useState<MailtoError>()
  const refs = useRef<Partial<Record<MailtoField, HTMLInputElement | HTMLTextAreaElement | null>>>({})
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault()
    reset()
    try { setResult(buildMailto(input, t('linkText'))) }
    catch (caught) {
      if (!(caught instanceof MailtoError)) throw caught
      setError(caught)
      refs.current[caught.field]?.focus()
    }
  }
  return <Workbench toolId="mailto-link-builder">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run} noValidate>
          <p id="mailto-address-hint" className="text-sm text-muted-foreground">{t('addressHint')}</p>
          {(Object.keys(empty) as MailtoField[]).map(field => {
            const props = {
              id: `mailto-${field}`, value: input[field],
              ref: (node: HTMLInputElement | HTMLTextAreaElement | null) => { refs.current[field] = node },
              'aria-invalid': error?.field === field,
              'aria-describedby': `${['to', 'cc', 'bcc'].includes(field) ? 'mailto-address-hint ' : ''}mailto-error`,
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setInput({ ...input, [field]: event.target.value }); reset() },
            }
            return <Field key={field} label={t(field)} htmlFor={`mailto-${field}`}>
              {field === 'body' ? <Textarea {...props} dir="auto" className="min-h-40 max-h-80 field-sizing-fixed" /> :
                <Input {...props} dir={field === 'subject' ? 'auto' : 'ltr'} autoComplete="off" spellCheck={false} />}
            </Field>
          })}
          <div id="mailto-error"><ErrorMessage>{error && t(`errors.${error.code}`, { limit: mailtoLimits[error.field] })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput({ to: 'hello+web@example.com, team@example.org', cc: 'review@example.com', bcc: '', subject: t('exampleSubject'), body: t('exampleBody') }); reset(); refs.current.to?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(empty); reset(); refs.current.to?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['formatHelp', 'encodingHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-3">
          {result ? <>
            <p data-testid="mailto-summary" className="text-sm">{t('summary', { count: result.recipientCount, bytes: result.bytes })}</p>
            <p className="text-sm text-muted-foreground">{t('clientHelp')}</p>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
        {result && <div className="space-y-6 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
          <div data-testid="mailto-uri"><Output key={result.uri} value={result.uri} label={t('uri')} filename="mailto-link.txt" /></div>
          <div data-testid="mailto-html"><Output key={result.html} value={result.html} label={t('html')} filename="mailto-link.html" /></div>
        </div>}
      </Panel>
    </div>
  </Workbench>
}
