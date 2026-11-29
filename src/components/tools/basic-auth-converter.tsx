import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { BasicAuthError, encodeBasicAuth, decodeBasicAuth, type BasicAuthField } from '@/lib/basic-auth'

export function BasicAuthConverter() {
  const t = useTranslations('basicAuth'), w = useTranslations('workbench')
  const [mode, setMode] = useState<'encode' | 'decode'>('encode')
  const [values, setValues] = useState({ username: '', password: '', header: '' })
  const [result, setResult] = useState<ReturnType<typeof encodeBasicAuth>>()
  const [error, setError] = useState<BasicAuthError>()
  const refs = useRef<Partial<Record<BasicAuthField, HTMLTextAreaElement | null>>>({})
  const reset = () => { setResult(undefined); setError(undefined) }
  const first = mode === 'encode' ? 'username' : 'header'
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(mode === 'encode' ? encodeBasicAuth(values.username, values.password) : decodeBasicAuth(values.header)) }
    catch (caught) {
      if (!(caught instanceof BasicAuthError)) throw caught
      setError(caught); refs.current[caught.field]?.focus()
    }
  }
  const report = result ? [t('username') + ': ' + JSON.stringify(result.username), t('password') + ': ' + JSON.stringify(result.password), '', t('encodingHelp'), '', t('privacy')].join('\n') : ''
  return <Workbench toolId="basic-auth-converter">
    <p className="rounded-md border p-3 text-sm">{t('privacy')}</p>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form className="space-y-4" onSubmit={run} autoComplete="off">
          <Field label={t('mode')} htmlFor="basic-auth-mode">
            <select id="basic-auth-mode" className="w-full rounded-md border bg-background p-2 text-sm" value={mode}
              onChange={event => { setMode(event.target.value as typeof mode); setValues({ username: '', password: '', header: '' }); reset() }}>
              <option value="encode">{t('encode')}</option><option value="decode">{t('decode')}</option>
            </select>
          </Field>
          {(mode === 'encode' ? ['username', 'password'] as const : ['header'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`basic-auth-${field}`}>
            <Textarea id={`basic-auth-${field}`} ref={element => { refs.current[field] = element }} dir="ltr" spellCheck={false} autoComplete="off" autoCapitalize="off"
              className="min-h-24 max-h-64 font-mono field-sizing-fixed" value={values[field]} aria-invalid={error?.field === field}
              aria-describedby={`basic-auth-${field}-hint${error?.field === field ? ' basic-auth-error' : ''}`}
              onChange={event => { setValues({ ...values, [field]: event.target.value }); reset() }} />
            <p id={`basic-auth-${field}-hint`} className="text-sm text-muted-foreground">{t(field === 'header' ? 'headerHint' : 'credentialsHint')}</p>
          </Field>)}
          <div id="basic-auth-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t(mode)}</Button>
            <Button type="button" variant="outline" onClick={() => { setValues(mode === 'encode' ? { username: 'Aladdin', password: 'open sesame', header: '' } : { username: '', password: '', header: 'Authorization: Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ==' }); reset(); refs.current[first]?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setValues({ username: '', password: '', header: '' }); reset(); refs.current[first]?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['encodingHelp', 'formatHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t('complete')}</p>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-64">
            <Output key={result.header} value={result.header} label={t('outputHeader')} filename="basic-auth-header.txt" />
            <Output key={report} value={report} label={t('report')} filename="basic-auth-credentials.txt" dir="auto" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
