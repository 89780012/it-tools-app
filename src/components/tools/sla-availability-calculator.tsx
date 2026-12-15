import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateSlaAvailability, slaBudgetPlaces, slaDurationUnits, slaExample, slaPeriodLimitDays,
  type SlaDurationUnit, type SlaInputs,
} from '@/lib/sla-availability-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'sla-availability-calculator'
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'
const emptyInputs: SlaInputs = { period: '', periodUnit: 'day', target: '', downtime: '', downtimeUnit: 'minute' }
type Result = ReturnType<typeof calculateSlaAvailability>
type Report = Extract<Result, { ok: true }>['report']
type ValueField = 'period' | 'target' | 'downtime'

function durationParts(seconds: string, locale: string) {
  const [whole, fraction] = seconds.split('.')
  const total = Number(whole)
  const secondsInMinute = total % 60
  const parts = [
    Math.floor(total / 86_400),
    Math.floor(total / 3_600) % 24,
    Math.floor(total / 60) % 60,
    fraction ? Number(`${secondsInMinute}.${fraction}`) : secondsInMinute,
  ]
  return slaDurationUnits.flatMap((unit, index) => {
    const amount = parts[index]
    if (amount === 0 && (unit !== 'second' || total !== 0)) return []
    return new Intl.NumberFormat(locale, {
      style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: slaBudgetPlaces,
    }).format(amount)
  })
}

function SlaResults({ report }: { report: Report }) {
  const locale = useLocale()
  const t = useTranslations('slaAvailability')
  const actual = report.actual
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 6 })
  const metrics = [
    { label: t('allowed'), value: durationParts(report.allowedDowntimeSeconds, locale) },
  ]
  if (actual) {
    const budget = actual.remainingBudgetSeconds
    metrics.push(
      { label: t('actual'), value: [percent.format(Number(actual.availabilityPercentRounded) / 100)] },
      {
        label: actual.meetsTarget ? t('remaining') : t('over'),
        value: durationParts(actual.meetsTarget ? budget : budget.slice(1), locale),
      },
    )
  }
  return (
    <>
      <dl className="space-y-2">
        {metrics.map(({ label, value }) => (
          <div key={label} className="space-y-1 rounded-md border bg-muted/30 p-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="flex flex-wrap gap-x-2 text-base font-semibold tabular-nums">
              {value.map((part, index) => <bdi key={index}>{part}</bdi>)}
            </dd>
          </div>
        ))}
      </dl>
      <Output label={t('report')} filename="sla-availability.json" mimeType="application/json"
        fixedHeight textareaClassName="h-44 min-h-44" value={JSON.stringify(report, null, 2)} />
    </>
  )
}

export function SlaAvailabilityCalculator() {
  const t = useTranslations('slaAvailability')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale())
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<Result>()
  const periodControl = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  let status = t('empty')
  if (report) {
    status = report.actual ? (report.actual.meetsTarget ? t('met') : t('missed')) : t('planned')
  }

  function change(update: Partial<SlaInputs>) {
    setInputs(current => ({ ...current, ...update }))
    setResult(undefined)
  }

  function reset(next: SlaInputs) {
    setInputs(next)
    setResult(undefined)
    periodControl.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateSlaAvailability(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      const field = event.currentTarget.elements.namedItem(`sla-${calculation.field}`)
      if (field instanceof HTMLInputElement) field.focus()
    }
  }

  function valueControl(name: ValueField) {
    const invalid = error?.field === name
    const hint = `sla-${name}-hint`
    return (
      <Field label={t(name)} htmlFor={`sla-${name}`}>
        <Input id={`sla-${name}`} ref={name === 'period' ? periodControl : undefined} dir="ltr"
          inputMode="decimal" autoComplete="off" value={inputs[name]}
          aria-required={name !== 'downtime'} aria-invalid={invalid}
          aria-describedby={invalid ? `sla-error ${hint}` : hint}
          onChange={event => change({ [name]: event.target.value })} />
      </Field>
    )
  }

  function durationControls(name: 'period' | 'downtime') {
    const unit = `${name}Unit` as const
    return (
      <div className="space-y-2">
        <div className="grid items-end gap-2 min-[360px]:grid-cols-[minmax(0,1fr)_minmax(0,7.5rem)]">
          {valueControl(name)}
          <Field label={t(unit)} htmlFor={`sla-${unit}`}>
            <select id={`sla-${unit}`} className={selectClass} value={inputs[unit]}
              onChange={event => change({ [unit]: event.target.value as SlaDurationUnit })}>
              {slaDurationUnits.map(option => <option key={option} value={option}>{t(`units.${option}`)}</option>)}
            </select>
          </Field>
        </div>
        <p id={`sla-${name}-hint`} className="text-sm text-muted-foreground">{t(`${name}Hint`)}</p>
      </div>
    )
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            {durationControls('period')}
            <div className="space-y-2">
              {valueControl('target')}
              <p id="sla-target-hint" className="text-sm text-muted-foreground">{t('targetHint')}</p>
            </div>
            {durationControls('downtime')}
            {error && (
              <div id="sla-error">
                <ErrorMessage>{error.error === 'periodLimit'
                  ? t('errors.periodLimit', { days: format.format(slaPeriodLimitDays) })
                  : t(`errors.${error.error}`)}</ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(slaExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm font-medium">{status}</p>
          {report && <SlaResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
