import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  generateNumberSequence, sequenceFields, type SequenceField, type SequenceFormat, type SequenceInputs, type SequenceResult,
} from '@/lib/number-sequence-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'number-sequence-generator'
const hintId = `${id}-hint`
const errorId = `${id}-error`
const formatId = `${id}-format`
const fieldId = (field: SequenceField) => `${id}-${field}`
const initial: SequenceInputs = { start: '', end: '', step: '1', padding: '' }
const example: SequenceInputs = { start: '3', end: '13', step: '2', padding: '3' }

export function NumberSequenceGenerator() {
  const t = useTranslations('numberSequence')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(initial)
  const [format, setFormat] = useState<SequenceFormat>('lines')
  const [result, setResult] = useState<SequenceResult>()
  const failure = result?.ok === false ? result.error : undefined
  const success = result?.ok ? result : undefined

  function reset(next: SequenceInputs) {
    setInputs(next)
    setFormat('lines')
    setResult(undefined)
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = generateNumberSequence(inputs, format)
    setResult(next)
    if (!next.ok) {
      const field = next.error === 'limit' ? 'step' : next.error
      const control = event.currentTarget.elements.namedItem(field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={generate} className="space-y-4">
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            <div className="grid grid-cols-2 items-end gap-3">
              {sequenceFields.map(field => {
                const invalid = failure === field || (failure === 'limit' && field === 'step')
                return (
                  <Field key={field} label={t(field)} htmlFor={fieldId(field)}>
                    <Input
                      id={fieldId(field)} name={field} value={inputs[field]} type="text" dir="ltr"
                      className="font-mono [unicode-bidi:bidi-override]"
                      inputMode={field === 'step' || field === 'padding' ? 'numeric' : undefined}
                      autoComplete="off" spellCheck={false}
                      aria-invalid={invalid || undefined}
                      aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
                      onChange={event => {
                        setInputs({ ...inputs, [field]: event.target.value })
                        setResult(undefined)
                      }}
                    />
                  </Field>
                )
              })}
            </div>
            <Field label={t('format')} htmlFor={formatId}>
              <select
                id={formatId} value={format}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
                onChange={event => {
                  setFormat(event.target.value === 'csv' ? 'csv' : 'lines')
                  setResult(undefined)
                }}
              >
                <option value="lines">{t('lines')}</option>
                <option value="csv">{t('csv')}</option>
              </select>
            </Field>
            {failure && <div id={errorId}><ErrorMessage>{t(`errors.${failure}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(initial)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <p role="status" className="text-sm text-muted-foreground">
            {success ? t('count', { count: new Intl.NumberFormat(locale).format(success.count) }) : t('emptyResult')}
          </p>
          {success && (
            <div className="max-sm:rtl:pr-10">
              <Output value={success.text} label={t('result')} filename={`number-sequence.${format === 'csv' ? 'csv' : 'txt'}`} fixedHeight />
            </div>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
