import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { deriveHkdf, HkdfError, HKDF_HASHES, type HkdfInput } from '@/lib/hkdf'

const defaults: HkdfInput = { ikm: '', salt: '', info: '', format: 'text', hash: 'SHA-256', length: '32' }
const example: HkdfInput = { ikm: '0b'.repeat(22), salt: '000102030405060708090a0b0c', info: 'f0f1f2f3f4f5f6f7f8f9', format: 'hex', hash: 'SHA-256', length: '42' }
const selectClass = 'h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm'
export function HkdfGenerator() {
  const t = useTranslations('hkdf'), w = useTranslations('workbench')
  const [input, setInput] = useState(defaults)
  const [result, setResult] = useState<Awaited<ReturnType<typeof deriveHkdf>>>()
  const [error, setError] = useState<HkdfError>()
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const focus = (field: keyof HkdfInput) => formRef.current?.querySelector<HTMLElement>(`#hkdf-${field}`)?.focus()
  const reset = () => { setResult(undefined); setError(undefined) }
  function update(field: keyof HkdfInput, value: string) { setInput(prev => ({ ...prev, [field]: value })); reset() }
  async function run(event: FormEvent) {
    event.preventDefault(); reset(); setBusy(true)
    try { setResult(await deriveHkdf(input)) }
    catch (caught) {
      const issue = caught instanceof HkdfError ? caught : new HkdfError('failed', 'ikm')
      setError(issue); requestAnimationFrame(() => focus(issue.field))
    } finally { setBusy(false) }
  }
  const attrs = (field: keyof HkdfInput) => ({ id: `hkdf-${field}`, value: input[field], 'aria-invalid': error?.field === field, 'aria-describedby': `hkdf-hint${error?.field === field ? ' hkdf-error' : ''}` })
  const report = result ? [t('report'), ...(['hash', 'length', 'ikmBytes', 'saltBytes', 'infoBytes', 'hex', 'base64'] as const).map(key => `${t(key)}: ${result[key]}`), '', t('scopeHelp')].join('\n') : ''
  return <Workbench toolId="hkdf-generator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form ref={formRef} onSubmit={run}>
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <Field label={t('format')} htmlFor="hkdf-format"><select {...attrs('format')} className={selectClass} onChange={e => update('format', e.target.value)}><option value="text">{t('text')}</option><option value="hex">{t('hexInput')}</option></select></Field>
            {(['ikm', 'salt', 'info'] as const).map(field => <Field key={field} label={t(field)} htmlFor={`hkdf-${field}`}>
              <Textarea {...attrs(field)} autoComplete="off" dir={input.format === 'hex' ? 'ltr' : 'auto'} spellCheck={false} className="min-h-20 font-mono field-sizing-fixed" onChange={e => update(field, e.target.value)} />
            </Field>)}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('hash')} htmlFor="hkdf-hash"><select {...attrs('hash')} dir="ltr" className={selectClass} onChange={e => update('hash', e.target.value)}>{HKDF_HASHES.map(hash => <option key={hash}>{hash}</option>)}</select></Field>
              <Field label={t('length')} htmlFor="hkdf-length"><Input {...attrs('length')} dir="ltr" inputMode="numeric" onChange={e => update('length', e.target.value)} /></Field>
            </div>
            <p id="hkdf-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
            <div id="hkdf-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{busy ? t('busy') : t('run')}</Button>
              <Button type="button" variant="outline" onClick={() => { setInput(example); reset(); focus('ikm') }}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => { setInput(defaults); reset(); focus('ikm') }}>{w('clear')}</Button>
            </div>
          </fieldset>
        </form>
        <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('helpTitle')}</summary><div className="mt-3 space-y-3 text-muted-foreground">{['encodingHelp', 'saltHelp', 'scopeHelp'].map(key => <p key={key}>{t(key)}</p>)}</div></details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" aria-busy={busy}>{!result && <p className="text-sm text-muted-foreground">{busy ? t('busy') : t('empty')}</p>}</div>
        {result && <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-24 [&_textarea]:max-h-64">
          <p role="status" className="text-sm">{t('complete', { count: result.length })}</p>
          <Output key={'hex' + result.hex} value={result.hex} label={t('hex')} filename="hkdf-key.hex.txt" />
          <Output key={'base64' + result.base64} value={result.base64} label={t('base64')} filename="hkdf-key.base64.txt" />
          <Output key={report} value={report} label={t('report')} dir="auto" filename="hkdf-report.txt" />
        </div>}
      </Panel>
    </div>
  </Workbench>
}
