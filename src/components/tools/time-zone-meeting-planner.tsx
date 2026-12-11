import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { TIME_ZONES } from '@/lib/time-extended'
import {
  findMeetingWindows, maxMeetingMinutes, maxMeetingParticipants, meetingExample,
  type Availability,
} from '@/lib/time-zone-meeting-planner'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'time-zone-meeting-planner'
const dateId = id + '-date'
const durationId = id + '-duration'
const zonesId = id + '-zones'
const errorId = id + '-error'

type Row = Availability & { key: number }
const emptyRow = (key: number): Row => ({ key, zone: '', start: '09:00', end: '17:00' })
const emptyRows = () => [emptyRow(0), emptyRow(1)]
const rowField = (key: number, field: keyof Availability) => `${id}-${key}-${field}`

function displayTime(value: string) {
  const minute = value.slice(0, 16).replace('T', ' ')
  return value.endsWith('Z') ? minute : minute + ' ' + value.slice(19)
}

export default function TimeZoneMeetingPlanner() {
  const t = useTranslations('meetingPlanner')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const form = useRef<HTMLFormElement>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const focusOnRender = useRef<string>(undefined)
  const nextKey = useRef(2)
  const [date, setDate] = useState('')
  const [duration, setDuration] = useState('30')
  const [rows, setRows] = useState(emptyRows)
  const [zoneOptions, setZoneOptions] = useState<string[]>()
  const [result, setResult] = useState<ReturnType<typeof findMeetingWindows>>()
  const report = result?.ok ? result.report : undefined
  const failure = result?.ok === false ? result : undefined
  const errorTarget = failure && ('participant' in failure
    ? rowField(rows[failure.participant].key, failure.error === 'equal' ? 'end' : failure.error)
    : failure.error === 'duration' ? durationId : failure.error === 'count' ? undefined : dateId)

  useEffect(() => {
    const target = errorTarget ?? focusOnRender.current
    focusOnRender.current = undefined
    if (target) form.current?.querySelector<HTMLInputElement>(`#${target}`)?.focus()
  }, [errorTarget, rows, result])

  function validationProps(field: string, hint?: string) {
    const invalid = errorTarget === field
    const details = [hint, invalid ? errorId : undefined].filter(Boolean).join(' ')
    return { 'aria-invalid': invalid || undefined, 'aria-describedby': details || undefined }
  }

  function validationMessage(field?: string) {
    if (failure && errorTarget === field) {
      return <div id={errorId}><ErrorMessage>{t(`errors.${failure.error}`)}</ErrorMessage></div>
    }
  }

  function suggestZones() {
    if (zoneOptions) return
    const suggestions = typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : TIME_ZONES.filter(zone => zone !== 'local')
    setZoneOptions([...new Set(['UTC', ...suggestions])])
  }

  function updateRow(key: number, field: keyof Availability, value: string) {
    setRows(previous => previous.map(row => row.key === key ? { ...row, [field]: value } : row))
    setResult(undefined)
  }

  function addRow() {
    const key = nextKey.current++
    focusOnRender.current = rowField(key, 'zone')
    setRows([...rows, emptyRow(key)])
    setResult(undefined)
  }

  function removeRow(index: number) {
    focusOnRender.current = rowField(rows[index - 1].key, 'zone')
    setRows(rows.filter((_, position) => position !== index))
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResult(findMeetingWindows({ date, duration, participants: rows }))
  }

  function loadExample() {
    setDate(meetingExample.date)
    setDuration(meetingExample.duration)
    setRows(meetingExample.participants.map((participant, key) => ({ ...participant, key })))
    nextKey.current = meetingExample.participants.length
    setResult(findMeetingWindows(meetingExample))
  }

  function clear() {
    setDate('')
    setDuration('30')
    setRows(emptyRows())
    setResult(undefined)
    nextKey.current = 2
    dateInput.current?.focus()
  }

  function interval(start: string, end: string) {
    return (
      <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm tabular-nums">
        <time dir="ltr" dateTime={start}>{displayTime(start)}</time>
        <span className="text-muted-foreground">{t('until')}</span>
        <time dir="ltr" dateTime={end}>{displayTime(end)}</time>
      </dd>
    )
  }

  const windows = report?.windows ?? []

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <Panel title={shared('input')}>
          <form ref={form} noValidate onSubmit={submit} className="@container space-y-4">
            <div className="grid gap-3 @min-[24rem]:grid-cols-2">
              <Field label={t('date')} htmlFor={dateId}>
                <Input ref={dateInput} id={dateId} type="date" min="2000-01-01" max="2099-12-31"
                  value={date} dir="ltr" required className="min-h-10"
                  {...validationProps(dateId, id + '-date-hint')}
                  onChange={event => { setDate(event.target.value); setResult(undefined) }} />
                <p id={id + '-date-hint'} className="text-xs text-muted-foreground">{t('dateHint')}</p>
                {validationMessage(dateId)}
              </Field>
              <Field label={t('duration')} htmlFor={durationId}>
                <Input id={durationId} type="number" min={1} max={maxMeetingMinutes} value={duration}
                  dir="ltr" required className="min-h-10"
                  {...validationProps(durationId)}
                  onChange={event => { setDuration(event.target.value); setResult(undefined) }} />
                {validationMessage(durationId)}
              </Field>
            </div>
            <p id={id + '-zone-hint'} className="text-sm text-muted-foreground">{t('zoneHint')}</p>
            <p id={id + '-hours-hint'} className="text-sm text-muted-foreground">{t('hoursHint')}</p>
            {rows.map((row, index) => {
              const number = numbers.format(index + 1)
              const zoneId = rowField(row.key, 'zone')
              return (
                <fieldset key={row.key} className="min-w-0 space-y-3 rounded-md border px-3 pb-3">
                  <legend className="px-1 text-sm font-medium">
                    {t(index === 0 ? 'referenceParticipant' : 'participant', { number })}
                  </legend>
                  <Field label={t('zone')} htmlFor={zoneId}>
                    <Input id={zoneId} type="text" list={zonesId} dir="ltr" required value={row.zone}
                      spellCheck={false} autoCorrect="off" autoCapitalize="off" maxLength={80}
                      className="min-h-10 px-2 font-mono"
                      {...validationProps(zoneId, id + '-zone-hint')}
                      onFocus={suggestZones}
                      onChange={event => updateRow(row.key, 'zone', event.target.value)} />
                    {validationMessage(zoneId)}
                  </Field>
                  <div className="grid grid-cols-2 items-end gap-2 sm:gap-3">
                    {(['start', 'end'] as const).map(field => {
                      const fieldId = rowField(row.key, field)
                      return (
                        <Field label={t(field)} htmlFor={fieldId} key={field}>
                          <Input id={fieldId} type="text" dir="ltr" required value={row[field]}
                            maxLength={5} className="min-h-10 font-mono"
                            {...validationProps(fieldId, id + '-hours-hint')}
                            onChange={event => updateRow(row.key, field, event.target.value)} />
                        </Field>
                      )
                    })}
                  </div>
                  {validationMessage(rowField(row.key, 'start'))}
                  {validationMessage(rowField(row.key, 'end'))}
                  {index > 0 && rows.length > 2 && (
                    <Button type="button" variant="outline" size="sm"
                      aria-label={t('removeParticipant', { number })} onClick={() => removeRow(index)}>
                      {t('remove')}
                    </Button>
                  )}
                </fieldset>
              )
            })}
            <datalist id={zonesId}>
              {zoneOptions?.map(zone => <option value={zone} key={zone} />)}
            </datalist>
            <Button type="button" variant="outline" disabled={rows.length >= maxMeetingParticipants} onClick={addRow}>
              {t('addParticipant')}
            </Button>
            {validationMessage()}
            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button type="submit">{t('find')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {report ? (windows.length ? t('found', { count: numbers.format(windows.length) }) : t('noMatch')) : t('empty')}
          </p>
          {!!windows.length && (
            <>
              <ul className="space-y-3">
                {windows.map(window => (
                  <li key={window.startUtc} className="space-y-2 rounded-md border bg-muted/30 p-3">
                    <p className="text-sm font-semibold">{t('windowMinutes', { minutes: numbers.format(window.minutes) })}</p>
                    <dl className="space-y-2">
                      <div>
                        <dt className="text-xs font-medium text-muted-foreground">UTC</dt>
                        {interval(window.startUtc, window.endUtc)}
                      </div>
                      {window.localTimes.map(({ zone, start, end }, index) => (
                        <div key={index}>
                          <dt className="text-xs font-medium text-muted-foreground">
                            {t('participant', { number: numbers.format(index + 1) })} · <bdi dir="ltr">{zone}</bdi>
                          </dt>
                          {interval(start, end)}
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
              <Output value={JSON.stringify(report, null, 2)} label={t('report')}
                filename="meeting-windows.json" mimeType="application/json;charset=utf-8"
                fixedHeight textareaClassName="h-36 min-h-36" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
