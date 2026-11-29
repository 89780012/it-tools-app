import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { derivePbkdf2, randomPbkdf2Salt, Pbkdf2Error, PBKDF2_HASHES, type Pbkdf2Input } from '@/lib/pbkdf2'

const defaults: Pbkdf2Input = { password: '', salt: '', saltFormat: 'text', hash: 'SHA-256', iterations: '100000', length: '32' }
const selectClass = 'h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm'
export function Pbkdf2Generator() {
  const t = useTranslations('pbkdf2'), w = useTranslations('workbench')
  const [input, setInput] = useState(defaults)
  const [result, setResult] = useState<Awaited<ReturnType<typeof derivePbkdf2>>>()
  const [error, setError] = useState<Pbkdf2Error>()
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const focus = (field: string) => formRef.current?.querySelector<HTMLElement>(`#pbkdf2-${field}`)?.focus()
  const reset = () => { setResult(undefined); setError(undefined) }
  function update(field: keyof Pbkdf2Input, value: string) { setInput(prev => ({ ...prev, [field]: value })); reset() }
  function fail(caught: unknown) {
    const issue = caught instanceof Pbkdf2Error ? caught : new Pbkdf2Error('failed', 'password')
    setError(issue)
    // Wait until the fieldset is enabled again before moving focus.
    requestAnimationFrame(() => focus(issue.field))
  }
  async function run(event: FormEvent) {
    event.preventDefault(); reset(); setBusy(true)
    try { setResult(await derivePbkdf2(input)) } catch (caught) { fail(caught) }
    finally { setBusy(false) }
  }
  const attrs = (field: keyof Pbkdf2Input) => ({ id: `pbkdf2-${field}`, 'aria-invalid': error?.field === field, 'aria-describedby': `pbkdf2-hint${error?.field === field ? ' pbkdf2-error' : ''}`, value: input[field] })
  const report = result ? [t('report'), `${t('hash')}: ${result.hash}`, `${t('iterations')}: ${result.iterations}`, `${t('length')}: ${result.length}`, `${t('saltBytes')}: ${result.saltBytes}`, `${t('saltHex')}: ${result.saltHex}`, `${t('hex')}: ${result.hex}`, `${t('base64')}: ${result.base64}`, '', t('scopeHelp')].join('\n') : ''
  return <Workbench toolId="pbkdf2-generator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form ref={formRef} onSubmit={run}>
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <Field label={t('password')} htmlFor="pbkdf2-password">
              <Input {...attrs('password')} type="password" autoComplete="off" dir="auto" onChange={e => update('password', e.target.value)} />
            </Field>
            <Field label={t('saltFormat')} htmlFor="pbkdf2-saltFormat">
              <select {...attrs('saltFormat')} className={selectClass} onChange={e => update('saltFormat', e.target.value)}><option value="text">{t('text')}</option><option value="hex">{t('hexSalt')}</option></select>
            </Field>
            <Field label={t('salt')} htmlFor="pbkdf2-salt">
              <Textarea {...attrs('salt')} dir={input.saltFormat === 'hex' ? 'ltr' : 'auto'} spellCheck={false} className="min-h-24 font-mono field-sizing-fixed" onChange={e => update('salt', e.target.value)} />
              <Button type="button" variant="outline" onClick={() => { reset(); try { setInput(prev => ({ ...prev, saltFormat: 'hex', salt: randomPbkdf2Salt() })); focus('salt') } catch (caught) { fail(caught) } }}>{t('randomSalt')}</Button>
            </Field>
            <Field label={t('hash')} htmlFor="pbkdf2-hash"><select {...attrs('hash')} className={selectClass} dir="ltr" onChange={e => update('hash', e.target.value)}>{PBKDF2_HASHES.map(hash => <option key={hash}>{hash}</option>)}</select></Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['iterations', 'length'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`pbkdf2-${field}`}><Input {...attrs(field)} dir="ltr" inputMode="numeric" onChange={e => update(field, e.target.value)} /></Field>)}
            </div>
            <p id="pbkdf2-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
            <div id="pbkdf2-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{busy ? t('busy') : t('run')}</Button>
              <Button type="button" variant="outline" onClick={() => { setInput({ ...defaults, password: 'password', salt: 'salt', iterations: '1' }); reset(); focus('password') }}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => { setInput(defaults); reset(); focus('password') }}>{w('clear')}</Button>
            </div>
          </fieldset>
        </form>
        <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('helpTitle')}</summary><div className="mt-3 space-y-3 text-muted-foreground">{['encodingHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div></details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" aria-busy={busy}>{!result && <p className="text-sm text-muted-foreground">{busy ? t('busy') : t('empty')}</p>}</div>
        {result && <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-64">
          <p role="status" className="text-sm">{t('complete', { count: result.length })}</p>
          <Output key={'hex' + result.hex} value={result.hex} label={t('hex')} filename="pbkdf2-key.hex.txt" />
          <Output key={'base64' + result.base64} value={result.base64} label={t('base64')} filename="pbkdf2-key.base64.txt" />
          <Output key={report} value={report} label={t('report')} dir="auto" filename="pbkdf2-report.txt" />
        </div>}
      </Panel>
    </div>
  </Workbench>
}
