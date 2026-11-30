import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { calculateIntegerRoot, IntegerRootError, type IntegerRootResult } from '@/lib/integer-root'

export function IntegerRoot() {
  const t = useTranslations('integerRoot'), w = useTranslations('workbench')
  const [value, setValue] = useState(''), [degree, setDegree] = useState('2')
  const [result, setResult] = useState<IntegerRootResult>(), [error, setError] = useState<IntegerRootError>()
  const valueRef = useRef<HTMLTextAreaElement>(null), degreeRef = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(calculateIntegerRoot(value, degree)) }
    catch (caught) {
      if (!(caught instanceof IntegerRootError)) throw caught
      setError(caught)
      if (caught.field === 'value') valueRef.current?.focus()
      else degreeRef.current?.focus()
    }
  }
  return <Workbench toolId="integer-root">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('value')} htmlFor="root-value">
            <Textarea id="root-value" ref={valueRef} value={value} dir="ltr" autoComplete="off" spellCheck={false}
              className="h-40 field-sizing-fixed font-mono" aria-invalid={error?.field === 'value'}
              aria-describedby={`root-hint${error?.field === 'value' ? ' root-error' : ''}`}
              onChange={event => { setValue(event.target.value); reset() }} />
          </Field>
          <Field label={t('degree')} htmlFor="root-degree">
            <Input id="root-degree" ref={degreeRef} value={degree} dir="ltr" inputMode="numeric" autoComplete="off"
              aria-invalid={error?.field === 'degree'} aria-describedby={`root-hint${error?.field === 'degree' ? ' root-error' : ''}`}
              onChange={event => { setDegree(event.target.value); reset() }} />
          </Field>
          <p id="root-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="root-error"><ErrorMessage>{error && t(`errors.${error.field}.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setValue('123456789012345678901234567890'); setDegree('3'); reset(); valueRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setValue(''); setDegree('2'); reset(); valueRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['mathHelp', 'inputHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <div key={JSON.stringify(result)} className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:min-h-0 [&_textarea]:h-32">
          <p role="status" className="rounded-md bg-muted p-3 text-sm">{t(result.perfect ? 'perfect' : 'notPerfect')}</p>
          <Output label={t('root')} value={result.root} filename="integer-root.txt" />
          <Output label={t('remainder')} value={result.remainder} filename="integer-root-remainder.txt" />
          <Output label={t('json')} value={JSON.stringify(result, null, 2)} filename="integer-root.json" />
        </div> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
