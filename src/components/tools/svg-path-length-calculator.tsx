import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { measureSvgPath, validateSvgPath, type SvgPathReport } from '@/lib/svg-path-length'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'svg-path-length-calculator'
const example = 'M 10 90 C 35 5, 65 5, 90 90 S 145 175, 170 90'
const defaultIntervals = '10'
const inputErrorId = 'svg-path-input-error'

type Measurement = NonNullable<ReturnType<typeof measureSvgPath>> & { path: string }
type Issue = { field: 'path' | 'intervals'; message: string }

function PathPreview({ measurement, caption }: { measurement: Measurement; caption: string }) {
  const { x, y, width, height } = measurement.bounds
  const unit = Math.max(width, height) || 1
  const pad = unit * 0.09
  return (
    <figure className="space-y-2">
      <svg aria-hidden="true" data-testid="svg-path-preview"
        className="h-36 w-full rounded-md border bg-muted/30 sm:h-44"
        viewBox={`${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`}
      >
        <path d={measurement.path} fill="none" className="stroke-foreground"
          strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {measurement.report.samples.map((sample, index) => (
          <circle key={index} cx={sample.x} cy={sample.y} r={unit * 0.006}
            className="fill-chart-2 stroke-chart-2" strokeWidth={4} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}

function SampleTable({ samples, format }: {
  samples: SvgPathReport['samples']
  format: Intl.NumberFormat
}) {
  const t = useTranslations('svgPathLength')
  return (
    <div className="space-y-2">
      <h2 id="svg-path-points" className="text-sm font-medium">{t('points')}</h2>
      <div role="region" aria-labelledby="svg-path-points" tabIndex={0}
        className="max-h-60 overflow-auto rounded-md border focus-visible:ring-2 focus-visible:ring-ring"
      >
        <table className="w-full table-fixed text-start text-xs tabular-nums" aria-labelledby="svg-path-points">
          <thead className="sticky top-0 bg-muted">
            <tr>
              <th scope="col" className="p-2 text-start">{t('distance')}</th>
              <th scope="col" className="p-2 text-start">X</th>
              <th scope="col" className="p-2 text-start">Y</th>
            </tr>
          </thead>
          <tbody>
            {samples.map(({ distance, x, y }, index) => (
              <tr key={index} className="border-t">
                {[distance, x, y].map((value, col) => (
                  <td key={col} className="wrap-anywhere p-2"><bdi>{format.format(value)}</bdi></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function SvgPathLengthCalculator() {
  const locale = useLocale()
  const t = useTranslations('svgPathLength')
  const w = useTranslations('workbench')
  const [path, setPath] = useState('')
  const [intervals, setIntervals] = useState(defaultIntervals)
  const [measurement, setMeasurement] = useState<Measurement>()
  const [issue, setIssue] = useState<Issue>()
  const pathField = useRef<HTMLTextAreaElement>(null)
  const intervalsField = useRef<HTMLInputElement>(null)
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 })

  function resetResult() {
    setMeasurement(undefined)
    setIssue(undefined)
  }

  function load(nextPath: string) {
    setPath(nextPath)
    setIntervals(defaultIntervals)
    resetResult()
    pathField.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    resetResult()
    const validated = validateSvgPath(path, intervals)
    if (!validated.ok) {
      const { error } = validated
      const message = 'position' in error
        ? t(`errors.${error.code}`, { position: format.format(error.position) })
        : t(`errors.${error.code}`)
      setIssue({ field: error.field, message })
      const control = error.field === 'path' ? pathField : intervalsField
      control.current?.focus()
      return
    }

    const result = measureSvgPath(validated.input)
    if (result) setMeasurement({ ...result, path: validated.input.path })
    else {
      setIssue({ field: 'path', message: t('errors.measurement') })
      pathField.current?.focus()
    }
  }

  const report = measurement?.report
  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 pr-6 sm:pr-8 md:pr-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <form onSubmit={calculate}>
            <fieldset disabled={import.meta.env.SSR} className="min-w-0 space-y-3">
              <Field label={t('path')} htmlFor="svg-path-data">
                <Textarea id="svg-path-data" ref={pathField} dir="ltr" spellCheck={false}
                  autoCapitalize="off" autoCorrect="off" autoComplete="off"
                  className="h-24 field-sizing-fixed font-mono md:h-32" value={path}
                  onChange={event => { setPath(event.target.value); resetResult() }}
                  aria-invalid={issue?.field === 'path' || undefined}
                  aria-describedby={issue?.field === 'path' ? `svg-path-hint ${inputErrorId}` : 'svg-path-hint'}
                />
                <p id="svg-path-hint" className="text-xs text-muted-foreground">{t('hint')}</p>
              </Field>
              <Field label={t('intervals')} htmlFor="svg-path-intervals">
                <Input id="svg-path-intervals" ref={intervalsField} dir="ltr" inputMode="numeric"
                  className="max-w-32 font-mono" value={intervals}
                  onChange={event => { setIntervals(event.target.value); resetResult() }}
                  aria-invalid={issue?.field === 'intervals' || undefined}
                  aria-describedby={issue?.field === 'intervals' ? inputErrorId : undefined}
                />
              </Field>
              {issue && <div id={inputErrorId}><ErrorMessage>{issue.message}</ErrorMessage></div>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit">{t('measure')}</Button>
                <Button type="button" variant="outline" onClick={() => load(example)}>{w('example')}</Button>
                <Button type="button" variant="ghost" onClick={() => load('')}>{w('clear')}</Button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <Panel title={w('output')} className="max-sm:gap-2 max-sm:py-4 max-sm:*:px-3">
          <p role="status" className={report ? 'text-base font-medium' : 'text-sm text-muted-foreground'}>
            {import.meta.env.SSR ? w('loadingTool') : report ? t('total', { length: format.format(report.totalLength) }) : t('waiting')}
          </p>
          {measurement && report && (
            <>
              <PathPreview measurement={measurement} caption={t('preview')} />
              <SampleTable samples={report.samples} format={format} />
              <Output value={JSON.stringify(report, null, 2)} label={t('report')} showPreview={false}
                filename="svg-path-length.json" mimeType="application/json;charset=utf-8" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
