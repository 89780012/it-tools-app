import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { previewRecurrence, recurrenceExample, type RecurrenceInput, type RecurrenceResult } from '@/lib/icalendar-recurrence'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'icalendar-recurrence-preview'
const empty = { start: '', rule: '', limit: '20' }

export default function ICalendarRecurrencePreview() {
  const t = useTranslations('icalendarRecurrence')
  const w = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const startRef = useRef<HTMLInputElement>(null)
  const ruleRef = useRef<HTMLTextAreaElement>(null)
  const limitRef = useRef<HTMLInputElement>(null)
  const fields = { start: startRef, rule: ruleRef, limit: limitRef }
  const [input, setInput] = useState<RecurrenceInput>(empty)
  const [result, setResult] = useState<RecurrenceResult>()
  const error = result?.ok === false ? result : undefined
  const dates = result?.ok ? result.dates : undefined

  function change(field: keyof RecurrenceInput, value: string) {
    setInput({ ...input, [field]: value })
    setResult(undefined)
  }

  function reset(value: RecurrenceInput) {
    setInput(value)
    setResult(undefined)
    startRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = previewRecurrence(input)
    setResult(next)
    if (!next.ok) fields[next.field].current?.focus()
  }

  function fieldProps(field: keyof RecurrenceInput) {
    const invalid = error?.field === field
    return {
      id: `${id}-${field}`,
      value: input[field],
      dir: 'ltr' as const,
      'aria-invalid': invalid || undefined,
      'aria-describedby': `${id}-${field}-hint${invalid ? ` ${id}-error` : ''}`,
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 max-md:pr-10 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('start')} htmlFor={`${id}-start`}>
              <Input {...fieldProps('start')} ref={startRef} autoComplete="off" placeholder="YYYY-MM-DD"
                className="font-mono" onChange={event => change('start', event.currentTarget.value)} />
              <p id={`${id}-start-hint`} className="text-sm text-muted-foreground">{t('startHint')}</p>
            </Field>
            <Field label={t('rule')} htmlFor={`${id}-rule`}>
              <Textarea {...fieldProps('rule')} ref={ruleRef} spellCheck={false} autoCapitalize="off"
                className="h-24 field-sizing-fixed font-mono" onChange={event => change('rule', event.currentTarget.value)} />
              <p id={`${id}-rule-hint`} className="wrap-anywhere text-sm text-muted-foreground">{t('ruleHint')}</p>
            </Field>
            <Field label={t('limit')} htmlFor={`${id}-limit`}>
              <Input {...fieldProps('limit')} ref={limitRef} inputMode="numeric" autoComplete="off"
                className="w-24 font-mono" onChange={event => change('limit', event.currentTarget.value)} />
              <p id={`${id}-limit-hint`} className="text-sm text-muted-foreground">{t('limitHint')}</p>
            </Field>
            {error && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${error.error}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:[&_button]:px-3">
              <Button type="submit">{t('preview')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(recurrenceExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(empty)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <div role="status" className="space-y-2 text-sm">
            <p className="font-medium">{dates ? t('summary', { count: numbers.format(dates.length) }) : t('waiting')}</p>
            {result?.ok && result.end !== 'rule' && (
              <p className="text-muted-foreground">{t(`end.${result.end}`)}</p>
            )}
          </div>
          {dates && (
            <Output value={`${dates.join('\n')}\n`} label={t('dates')} filename="recurrence-dates.txt" fixedHeight />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
