import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateRunningPace, runningDistanceUnits, runningPaceExample,
  type RunningPaceInput, type RunningPaceReport,
} from '@/lib/running-pace-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'running-pace-calculator'
const errorId = `${id}-error`
const pageSize = 10
const emptyInput: RunningPaceInput = { distance: '', unit: 'km', duration: '' }

function clockTime(seconds: number): string {
  const value = Math.round(seconds)
  const minutes = Math.floor(value / 60)
  const remainder = String(value % 60).padStart(2, '0')
  if (minutes < 60) return `${minutes}:${remainder}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${remainder}`
}

function formatPace(seconds: number, underSecond: string): string {
  return seconds < 1 ? underSecond : clockTime(seconds)
}

function PaceResult({ report }: { report: RunningPaceReport }) {
  const t = useTranslations('runningPace')
  const catalog = useTranslations('catalogNavigation')
  const locale = useLocale()
  const distance = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 })
  const speed = new Intl.NumberFormat(locale, { maximumSignificantDigits: 6 })
  const [page, setPage] = useState(1)
  const pageCount = Math.ceil(report.splits.length / pageSize)
  const offset = (page - 1) * pageSize
  const metrics = {
    paceKm: formatPace(report.secondsPerKilometer, t('underSecond')),
    paceMi: formatPace(report.secondsPerMile, t('underSecond')),
    speedKm: speed.format(report.kilometersPerHour),
    speedMi: speed.format(report.milesPerHour),
  }

  return (
    <>
      <dl aria-live="polite" className="grid grid-cols-2 gap-3" data-testid="pace-summary">
        {Object.entries(metrics).map(([metric, value]) => (
          <div key={metric} className="min-w-0 rounded-md border bg-muted/40 p-2.5">
            <dt className="wrap-anywhere text-xs text-muted-foreground">{t(metric)}</dt>
            <dd className="wrap-anywhere font-medium tabular-nums"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      <div className="space-y-2">
        <table className="w-full text-sm tabular-nums" aria-describedby={`${id}-splits-hint`}>
          <caption className="pb-2 text-start font-medium">{t('splits', { unit: t(`units.${report.unit}`) })}</caption>
          <thead className="bg-muted/50 text-xs">
            <tr>
              {(['checkpoint', 'splitTime', 'elapsed'] as const).map(key => (
                <th key={key} scope="col" className="wrap-anywhere p-1.5 text-start">{t(key)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.splits.slice(offset, offset + pageSize).map(split => (
              <tr key={split.number} className="border-b">
                <th scope="row" className="p-1.5 text-start font-normal"><bdi>{distance.format(split.cumulativeDistance)}</bdi></th>
                <td className="p-1.5"><bdi dir="ltr">{clockTime(split.seconds)}</bdi></td>
                <td className="p-1.5"><bdi dir="ltr">{clockTime(split.elapsedSeconds)}</bdi></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p id={`${id}-splits-hint`} className="text-xs text-muted-foreground">{t('splitsHint')}</p>
        {pageCount > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
              {catalog('previous')}
            </Button>
            <span role="status" className="text-xs">{t('page', { current: distance.format(page), total: distance.format(pageCount) })}</span>
            <Button type="button" size="sm" variant="outline" disabled={page === pageCount} onClick={() => setPage(page + 1)}>
              {catalog('next')}
            </Button>
          </div>
        )}
      </div>
      <Output showPreview={false} label={t('report')} value={JSON.stringify(report, null, 2)}
        filename="running-pace.json" mimeType="application/json" />
    </>
  )
}

export default function RunningPaceCalculator() {
  const t = useTranslations('runningPace')
  const shared = useTranslations('workbench')
  const distanceField = useRef<HTMLInputElement>(null)
  const durationField = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState(emptyInput)
  const [result, setResult] = useState<ReturnType<typeof calculateRunningPace>>()
  const error = result?.ok === false ? result.field : undefined

  function update(values: RunningPaceInput, focus = false) {
    setInput(values)
    setResult(undefined)
    if (focus) distanceField.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateRunningPace(input)
    setResult(next)
    if (!next.ok) (next.field === 'distance' ? distanceField : durationField).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('distance')} htmlFor={`${id}-distance`}>
              <Input id={`${id}-distance`} ref={distanceField} dir="ltr" inputMode="decimal" autoComplete="off" required
                value={input.distance} placeholder={runningPaceExample.distance} aria-invalid={error === 'distance' || undefined}
                aria-describedby={error === 'distance' ? errorId : undefined}
                onChange={event => update({ ...input, distance: event.currentTarget.value })} />
            </Field>
            <Field label={t('unit')} htmlFor={`${id}-unit`}>
              <select id={`${id}-unit`} value={input.unit}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring"
                onChange={event => update({ ...input, unit: event.currentTarget.value as RunningPaceInput['unit'] })}>
                {runningDistanceUnits.map(unit => <option value={unit} key={unit}>{t(`unitNames.${unit}`)}</option>)}
              </select>
            </Field>
            <Field label={t('duration')} htmlFor={`${id}-duration`}>
              <Input id={`${id}-duration`} ref={durationField} dir="ltr" autoComplete="off" required
                value={input.duration} placeholder={runningPaceExample.duration} aria-invalid={error === 'duration' || undefined}
                aria-describedby={error === 'duration' ? errorId : `${id}-duration-hint`}
                onChange={event => update({ ...input, duration: event.currentTarget.value })} />
              <p id={`${id}-duration-hint`} className="text-xs text-muted-foreground">{t('durationHint')}</p>
            </Field>
            {error && <div id={errorId}><ErrorMessage>{t(`errors.${error}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(runningPaceExample, true)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => update(emptyInput, true)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          {result?.ok ? <PaceResult report={result.report} /> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </Panel>
      </div>
    </Workbench>
  )
}
