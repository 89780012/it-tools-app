import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { bdpLimits, calculateBandwidthDelayProduct, rateUnits, windowUnits, type BdpInput } from '@/lib/bandwidth-delay-product'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'bandwidth-delay-product-calculator'
const defaults: BdpInput = { rate: '', rateUnit: 'Mbps', rtt: '', window: '', windowUnit: 'KiB' }
const example: BdpInput = { ...defaults, rate: '100', rtt: '80', window: '256' }
const fields = ['rate', 'rtt', 'window'] as const

export default function BandwidthDelayProductCalculator() {
  const t = useTranslations('bandwidthDelayProduct')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const rateInput = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState(defaults)
  const [result, setResult] = useState<ReturnType<typeof calculateBandwidthDelayProduct>>()
  const issue = result?.ok === false ? result : undefined
  const report = result?.ok ? result : undefined
  const number = new Intl.NumberFormat(locale)
  const measured = new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 })
  const small = new Intl.NumberFormat(locale, { notation: 'scientific', maximumSignificantDigits: 5 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 6 })
  const formatMeasure = (value: number) => (value < 0.000001 ? small : measured).format(value)
  const rows = report ? [
    { key: 'inFlight', value: `${formatMeasure(report.inFlightBytes)} B` },
    { key: 'minimum', value: `${number.format(report.minimumWindow)} B` },
    ...(report.comparison ? [
      { key: 'throughput', value: `${formatMeasure(report.comparison.throughputMbps)} Mbps` },
      { key: 'utilization', value: percent.format(report.comparison.utilization) },
    ] : []),
  ] : []
  const exported = report ? [
    t('report'),
    `${t('rate')}: ${input.rate.trim()} ${input.rateUnit}`,
    `${t('rtt')}: ${input.rtt.trim()}`,
    ...(report.comparison ? [`${t('window')}: ${input.window.trim()} ${input.windowUnit}`] : []),
    '',
    ...rows.map(({ key, value }) => `${t(key)}: ${value}`),
  ].join('\n') : ''

  function edit(next: Partial<BdpInput>) {
    setInput(current => ({ ...current, ...next }))
    setResult(undefined)
  }

  function reset(next: BdpInput) {
    setInput(next)
    setResult(undefined)
    rateInput.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateBandwidthDelayProduct(input)
    setResult(next)
    if (!next.ok) {
      const control = event.currentTarget.elements.namedItem(next.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form className="space-y-4" onSubmit={calculate} noValidate>
            <p id={`${id}-format`} className="text-sm text-muted-foreground">{t('format')}</p>
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const error = issue?.field === field ? issue.code : undefined
              const units = field === 'rate' ? rateUnits : field === 'window' ? windowUnits : undefined
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <div className="flex items-center gap-2">
                    <Input id={fieldId} name={field} dir="ltr" autoComplete="off" value={input[field]}
                      ref={field === 'rate' ? rateInput : undefined}
                      inputMode={field === 'window' ? 'numeric' : 'decimal'} required={field !== 'window'}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={`${fieldId}-hint${field !== 'window' ? ` ${id}-format` : ''}${error ? ` ${fieldId}-error` : ''}`}
                      onChange={event => edit({ [field]: event.currentTarget.value })} />
                    {units && <select aria-label={t(field === 'rate' ? 'rateUnit' : 'windowUnit')} dir="ltr"
                      className="h-9 shrink-0 rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      value={field === 'rate' ? input.rateUnit : input.windowUnit}
                      onChange={event => {
                        const value = event.currentTarget.value
                        if (field === 'rate') edit({ rateUnit: rateUnits.find(unit => unit === value) ?? defaults.rateUnit })
                        else edit({ windowUnit: windowUnits.find(unit => unit === value) ?? defaults.windowUnit })
                      }}>
                      {units.map(unit => <option key={unit}>{unit}</option>)}
                    </select>}
                  </div>
                  <p id={`${fieldId}-hint`} className="text-xs text-muted-foreground">{t(`${field}Hint`)}</p>
                  {error && <div id={`${fieldId}-error`}><ErrorMessage>
                    {t(`errors.${error}`, { max: number.format(bdpLimits[field]) })}
                  </ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2 max-sm:pr-12">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(defaults)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className={report ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {report ? t('summary', { bytes: number.format(report.minimumWindow) }) : t('waiting')}
          </p>
          {report && <>
            <dl className="grid gap-2 sm:grid-cols-2">
              {rows.map(({ key, value }) => <div key={key} className="min-w-0 rounded-md border p-3">
                <dt className="text-sm text-muted-foreground">{t(key)}</dt>
                <dd className="mt-1 wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{value}</bdi></dd>
              </div>)}
            </dl>
            {report.comparison && <p className="text-sm text-muted-foreground">{t('estimate')}</p>}
            <Output value={exported} label={t('report')} dir={locale === 'ar' ? 'rtl' : 'ltr'}
              filename="bandwidth-delay-product.txt" showPreview={false} copyError={t('copyError')}
              actionsClassName="max-sm:pr-12" />
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
