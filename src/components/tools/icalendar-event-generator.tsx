import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { generateCalendarEvent, textLimits, type CalendarEventInput } from '@/lib/icalendar-event-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'icalendar-event-generator'
const modes = ['timed', 'allDay'] as const
const textFields = ['title', 'location', 'description'] as const
const dateFields = ['start', 'end'] as const
const exampleDates = {
  timed: { start: '2030-07-15T14:00', end: '2030-07-15T14:45' },
  allDay: { start: '2030-07-15', end: '2030-07-16' },
}
const empty: CalendarEventInput = {
  mode: 'timed', title: '', start: '', end: '', location: '', description: '',
}

export default function ICalendarEventGenerator() {
  const t = useTranslations('calendarEvent')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof generateCalendarEvent>>()
  const titleRef = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result.error : undefined
  const hintId = id + '-date-hint'
  const errorId = id + '-error'

  function update(patch: Partial<CalendarEventInput>) {
    setInput(current => ({ ...current, ...patch }))
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = generateCalendarEvent(input)
    setResult(next)
    if (!next.ok) {
      const field = event.currentTarget.elements.namedItem(next.error.field)
      if (field instanceof HTMLElement) field.focus()
    }
  }

  function example() {
    const sample = {
      mode: input.mode,
      ...exampleDates[input.mode],
      title: t('exampleTitle'),
      location: t('exampleLocation'),
      description: t('exampleDescription'),
    }
    setInput(sample)
    setResult(generateCalendarEvent(sample))
    titleRef.current?.focus()
  }

  function clear() {
    update({ ...empty, mode: input.mode })
    titleRef.current?.focus()
  }

  function fieldError(field: string) {
    if (error?.field !== field) return null
    const values = error.code === 'length' ? { limit: new Intl.NumberFormat(locale).format(error.limit) } : undefined
    return <div id={errorId}><ErrorMessage>{t('errors.' + error.code, values)}</ErrorMessage></div>
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="@container space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">{t('modeLabel')}</legend>
              <div className="flex flex-wrap gap-2">
                {modes.map(mode => (
                  <label key={mode} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
                    <input type="radio" name="mode" value={mode} checked={input.mode === mode}
                      className="size-4 shrink-0 accent-primary"
                      onChange={() => update({ mode, start: '', end: '' })} />
                    {t('mode.' + mode)}
                  </label>
                ))}
              </div>
            </fieldset>
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint.' + input.mode)}</p>
            <div className="grid gap-3 @min-[25rem]:grid-cols-2">
              {dateFields.map(field => {
                const fieldId = id + '-' + field
                const invalid = error?.field === field
                return (
                  <Field key={field} label={t('dateLabel.' + input.mode + '.' + field)} htmlFor={fieldId}>
                    <Input key={input.mode} id={fieldId} name={field} dir="ltr" required
                      type={input.mode === 'allDay' ? 'date' : 'datetime-local'}
                      className="[color-scheme:light] dark:[color-scheme:dark]"
                      value={input[field]} aria-invalid={invalid || undefined}
                      aria-describedby={invalid ? hintId + ' ' + errorId : hintId}
                      onChange={event => update({ [field]: event.currentTarget.value })} />
                    {fieldError(field)}
                  </Field>
                )
              })}
            </div>
            {textFields.map(field => {
              const fieldId = id + '-field-' + field
              const invalid = error?.field === field
              const props = {
                id: fieldId,
                name: field,
                dir: 'auto',
                'aria-invalid': invalid || undefined,
                'aria-describedby': invalid ? errorId : undefined,
                maxLength: textLimits[field],
                value: input[field],
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                  update({ [field]: event.currentTarget.value }),
              }
              return (
                <Field key={field} label={t('textLabel.' + field)} htmlFor={fieldId}>
                  {field === 'description' ? <Textarea {...props} /> :
                    <Input {...props} required={field === 'title'} ref={field === 'title' ? titleRef : undefined} />}
                  {fieldError(field)}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={example}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className={result?.ok ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {result?.ok ? t('ready') : t('empty')}
          </p>
          {result?.ok && (
            <Output key={result.value} value={result.value} label={t('output')}
              filename="event.ics" mimeType="text/calendar;charset=utf-8" fixedHeight />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
