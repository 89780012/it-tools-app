import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { calculateElectricityCost, electricityLimits, type ElectricityInputs } from '@/lib/electricity-cost'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'electricity-cost-calculator'
const emptyInputs: ElectricityInputs = { devices: '', days: '', rate: '' }
const metrics = ['dailyKWh', 'periodKWh', 'periodCost'] as const

function formatEstimate(value: string, number: Intl.NumberFormat) {
  const [whole, fraction] = value.split('.')
  const integer = number.format(BigInt(whole))
  if (!fraction) return integer

  // Localize both parts without converting the entire exact decimal to a float.
  const locale = number.resolvedOptions().locale
  const separator = number.formatToParts(1.1).find(part => part.type === 'decimal')?.value ?? '.'
  const fractionalDigits = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: fraction.length,
    useGrouping: false,
  }).format(Number(fraction))
  return `${integer}${separator}${fractionalDigits}`
}

export default function ElectricityCostCalculator() {
  const t = useTranslations('electricityCost')
  const w = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(emptyInputs)
  const [calculation, setCalculation] = useState<ReturnType<typeof calculateElectricityCost>>()
  const devicesRef = useRef<HTMLTextAreaElement>(null)
  const report = calculation?.ok ? calculation.report : undefined
  const error = calculation?.ok === false ? calculation : undefined
  const limits = Object.fromEntries(Object.entries(electricityLimits)
    .map(([key, value]) => [key, number.format(value)]))

  function update(next: ElectricityInputs) {
    setInput(next)
    setCalculation(undefined)
  }

  function reset(next: ElectricityInputs) {
    update(next)
    devicesRef.current?.focus()
  }

  function loadExample() {
    reset({
      devices: `${t('exampleFridge')} | ${number.format(80)} | ${number.format(1)} | ${number.format(480)}\n`
        + `${t('exampleLamps')} | ${number.format(12.5)} | ${number.format(2)} | ${number.format(180)}`,
      days: number.format(30),
      rate: number.format(0.25),
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = calculateElectricityCost(input)
    setCalculation(result)
    if (!result.ok) {
      const field = event.currentTarget.elements.namedItem(result.field)
      if (field instanceof HTMLElement) field.focus()
    }
  }

  function description(field: keyof ElectricityInputs) {
    const hint = `${id}-${field}-hint`
    return error?.field === field ? `${hint} ${id}-error` : hint
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label={t('devices')} htmlFor={`${id}-devices`}>
              <Textarea
                id={`${id}-devices`} name="devices" ref={devicesRef} dir="auto" required
                spellCheck={false} wrap="soft"
                className="h-36 field-sizing-fixed whitespace-pre-wrap wrap-anywhere text-start font-mono [unicode-bidi:plaintext]"
                value={input.devices} onChange={event => update({ ...input, devices: event.currentTarget.value })}
                aria-invalid={error?.field === 'devices' || undefined} aria-describedby={description('devices')}
              />
              <p id={`${id}-devices-hint`} className="text-sm text-muted-foreground">{t('devicesHint', limits)}</p>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              {(['days', 'rate'] as const).map(field => (
                <Field key={field} label={t(field)} htmlFor={`${id}-${field}`}>
                  <Input
                    id={`${id}-${field}`} name={field} dir="ltr" required
                    inputMode={field === 'days' ? 'numeric' : 'decimal'} autoComplete="off"
                    value={input[field]} onChange={event => update({ ...input, [field]: event.currentTarget.value })}
                    aria-invalid={error?.field === field || undefined} aria-describedby={description(field)}
                  />
                  <p id={`${id}-${field}-hint`} className="text-sm text-muted-foreground">{t(`${field}Hint`, limits)}</p>
                </Field>
              ))}
            </div>
            {error && (
              <div id={`${id}-error`}>
                <ErrorMessage>{t(`errors.${error.error}`, {
                  ...limits,
                  ...(error.line !== undefined && { line: number.format(error.line) }),
                })}</ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
          <p role="status" className="text-sm text-muted-foreground">{t(report ? 'ready' : 'waiting')}</p>
          {report && (
            <>
              <dl className="grid gap-2 min-[420px]:grid-cols-2">
                {metrics.map(metric => (
                  <div key={metric} className="min-w-0 space-y-1 rounded-md border bg-muted/40 p-3">
                    <dt className="text-sm text-muted-foreground">{t(metric)}</dt>
                    <dd data-testid={metric} className="wrap-anywhere text-xl font-semibold tabular-nums">
                      {formatEstimate(report[metric], number)}
                    </dd>
                  </div>
                ))}
              </dl>
              <details className="rounded-md border">
                <summary className="cursor-pointer p-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
                  {t('breakdown')}
                </summary>
                <ul className="divide-y border-t">
                  {report.devices.map((device, index) => (
                    <li key={index} className="space-y-2 p-3 text-sm">
                      <p dir="auto" className="wrap-anywhere font-medium">{device.name}</p>
                      <dl className="grid gap-2 min-[420px]:grid-cols-2">
                        {(['periodKWh', 'periodCost'] as const).map(metric => (
                          <div key={metric} className="min-w-0">
                            <dt className="text-muted-foreground">{t(metric)}</dt>
                            <dd className="wrap-anywhere tabular-nums">{formatEstimate(device[metric], number)}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </details>
              <Output value={JSON.stringify(report, null, 2)} label={t('report')} fixedHeight
                filename="electricity-cost.json" mimeType="application/json;charset=utf-8" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
