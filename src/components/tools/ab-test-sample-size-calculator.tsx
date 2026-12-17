import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateSampleSize,
  confidenceLevels,
  powerLevels,
  rateFields,
  type SampleSizeInputs,
} from '@/lib/ab-test-sample-size-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'ab-test-sample-size-calculator'
const defaults: SampleSizeInputs = { baseline: '', target: '', confidence: 95, power: 80 }
const example: SampleSizeInputs = { ...defaults, baseline: '10', target: '12' }
const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring'

export function AbTestSampleSizeCalculator() {
  const t = useTranslations('abTestSampleSize')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(defaults)
  const [result, setResult] = useState<ReturnType<typeof calculateSampleSize>>()
  const firstInput = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined

  const integer = new Intl.NumberFormat(locale)
  const points = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', maximumFractionDigits: 2 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })
  const signedPercent = new Intl.NumberFormat(locale, {
    style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 2,
  })

  function edit(next: Partial<SampleSizeInputs>) {
    setInputs(current => ({ ...current, ...next }))
    setResult(undefined)
  }

  function reset(next: SampleSizeInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateSampleSize(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      const control = event.currentTarget.elements.namedItem(calculation.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('rateHint')}</p>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {rateFields.map(field => {
                const inputId = `${id}-${field}`
                const issue = error?.field === field ? error.error : undefined
                return (
                  <Field key={field} label={t(field)} htmlFor={inputId}>
                    <Input id={inputId} name={field} dir="ltr" inputMode="decimal" autoComplete="off"
                      ref={field === 'baseline' ? firstInput : undefined} value={inputs[field]}
                      aria-required="true" aria-invalid={Boolean(issue)}
                      aria-describedby={issue ? `${inputId}-error ${id}-hint` : `${id}-hint`}
                      onChange={event => edit({ [field]: event.target.value })} />
                    {issue && <div id={`${inputId}-error`}><ErrorMessage>{t(`errors.${issue}`)}</ErrorMessage></div>}
                  </Field>
                )
              })}
              <Field label={t('confidence')} htmlFor={`${id}-confidence`}>
                <select id={`${id}-confidence`} className={selectClass} value={inputs.confidence}
                  onChange={event => {
                    const confidence = confidenceLevels.find(level => level === Number(event.target.value))
                    if (confidence !== undefined) edit({ confidence })
                  }}>
                  {confidenceLevels.map(level => <option key={level} value={level}>{percent.format(level / 100)}</option>)}
                </select>
              </Field>
              <Field label={t('power')} htmlFor={`${id}-power`}>
                <select id={`${id}-power`} className={selectClass} value={inputs.power}
                  onChange={event => {
                    const power = powerLevels.find(level => level === Number(event.target.value))
                    if (power !== undefined) edit({ power })
                  }}>
                  {powerLevels.map(level => <option key={level} value={level}>{percent.format(level / 100)}</option>)}
                </select>
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(defaults)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('empty')}</p>
          {report && (
            <>
              <dl className="grid gap-2 min-[360px]:grid-cols-2">
                {[
                  { label: t('perGroup'), value: integer.format(report.sampleSizePerGroup), primary: true },
                  { label: t('total'), value: integer.format(report.totalSampleSize), primary: true },
                  { label: t('points'), value: points.format(report.changePercentagePoints), primary: false },
                  { label: t('relative'), value: signedPercent.format(report.relativeChangePercent / 100), primary: false },
                ].map(({ label, value, primary }) => (
                  <div key={label} className={primary ? 'min-w-0 rounded-md border bg-muted/40 p-3' : 'min-w-0 rounded-md border p-3'}>
                    <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{label}</dt>
                    <dd className="mt-1 wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{value}</bdi></dd>
                  </div>
                ))}
              </dl>
              {report.lowExpectedCount && (
                <p role="status" className="rounded-md border border-amber-500/60 bg-amber-500/10 p-3 text-sm">
                  {t('warning')}
                </p>
              )}
              <Output label={t('report')} value={JSON.stringify(report, null, 2)}
                filename="ab-test-sample-size.json" mimeType="application/json"
                fixedHeight textareaClassName="h-40 min-h-40" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
