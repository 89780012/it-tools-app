import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateConfusionMatrix,
  confusionMatrixFields,
  type ConfusionMatrixInputs,
  type ConfusionMatrixReport,
} from '@/lib/confusion-matrix-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'confusion-matrix-calculator'
const emptyInputs: ConfusionMatrixInputs = {
  truePositive: '', falseNegative: '', falsePositive: '', trueNegative: '',
}
const example: ConfusionMatrixInputs = {
  truePositive: '42', falseNegative: '8', falsePositive: '18', trueNegative: '132',
}
const metricKeys = ['accuracy', 'precision', 'recall', 'specificity', 'f1', 'balancedAccuracy'] as const

function MatrixResults({ report }: { report: ConfusionMatrixReport }) {
  const t = useTranslations('confusionMatrix')
  const locale = useLocale()
  const integer = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })
  const { counts, totals, metrics } = report
  const rows = [
    [t('actualPositive'), counts.truePositive, counts.falseNegative, totals.actualPositive],
    [t('actualNegative'), counts.falsePositive, counts.trueNegative, totals.actualNegative],
    [t('total'), totals.predictedPositive, totals.predictedNegative, totals.samples],
  ] as const

  return (
    <>
      <div className="rounded-md border bg-muted/30 p-2 sm:p-3">
        <h2 id={`${id}-matrix`} className="pb-2 text-sm font-semibold">{t('matrix')}</h2>
        <div role="region" aria-labelledby={`${id}-matrix`} tabIndex={0}
          className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <table aria-labelledby={`${id}-matrix`} className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b">
                <td className="w-[30%]" />
                <th scope="col" className="p-1 font-medium hyphens-auto">{t('predictedPositive')}</th>
                <th scope="col" className="p-1 font-medium hyphens-auto">{t('predictedNegative')}</th>
                <th scope="col" className="p-1 font-medium whitespace-nowrap">{t('total')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, ...values]) => (
                <tr key={label} className="border-b last:border-b-0">
                  <th scope="row" className="p-1 text-start font-medium hyphens-auto">{label}</th>
                  {values.map((value, index) => (
                    <td key={index} className="p-1 text-center whitespace-nowrap tabular-nums"><bdi>{integer.format(value)}</bdi></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t('metricsHeading')}</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {metricKeys.map(key => (
            <div key={key} className="min-w-0 rounded-md border p-2 sm:p-3">
              <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(`metrics.${key}`)}</dt>
              <dd className="mt-1 wrap-anywhere text-sm font-semibold tabular-nums">
                {metrics[key] === null ? t('undefinedMetric') : <bdi>{percent.format(metrics[key])}</bdi>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <Output label={t('report')} value={JSON.stringify(report, null, 2)}
        filename="confusion-matrix.json" mimeType="application/json"
        fixedHeight textareaClassName="h-40 min-h-40" />
    </>
  )
}

export function ConfusionMatrixCalculator() {
  const t = useTranslations('confusionMatrix')
  const w = useTranslations('workbench')
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<ReturnType<typeof calculateConfusionMatrix>>()
  const firstInput = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined

  function reset(next: ConfusionMatrixInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateConfusionMatrix(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      if (calculation.error === 'emptyMatrix') {
        firstInput.current?.focus()
      } else {
        const control = event.currentTarget.elements.namedItem(calculation.field)
        if (control instanceof HTMLInputElement) control.focus()
      }
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('countHint')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {confusionMatrixFields.map((field, index) => {
                const inputId = `${id}-${field}`
                const invalid = error?.error === 'invalidCount' && error.field === field
                const describeError = invalid || (index === 0 && error?.error === 'emptyMatrix')
                return (
                  <Field key={field} label={t(`counts.${field}`)} htmlFor={inputId}>
                    <Input id={inputId} name={field} ref={index === 0 ? firstInput : undefined} dir="ltr"
                      inputMode="numeric" autoComplete="off" value={inputs[field]} aria-required="true"
                      aria-invalid={invalid} aria-describedby={describeError ? `${id}-error ${id}-hint` : `${id}-hint`}
                      onChange={event => {
                        const value = event.target.value
                        setInputs(current => ({ ...current, [field]: value }))
                        setResult(undefined)
                      }} />
                    {invalid && <div id={`${id}-error`}><ErrorMessage>{t('errors.invalidCount')}</ErrorMessage></div>}
                  </Field>
                )
              })}
            </div>
            {error?.error === 'emptyMatrix' && (
              <div id={`${id}-error`}><ErrorMessage>{t('errors.emptyMatrix')}</ErrorMessage></div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('empty')}</p>
          {report && <MatrixResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
