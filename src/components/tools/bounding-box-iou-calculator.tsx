import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { boxInputLimit, calculateBoxIou, type IouReport } from '@/lib/bounding-box-iou'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'bounding-box-iou-calculator'
const hintId = `${id}-hint`
const errorId = `${id}-error`
const empty = { a: '', b: '' }
const example = { a: '10 20 110 120', b: '60 40 160 140' }

function OverlapDiagram({ report }: { report: IouReport }) {
  const t = useTranslations('boundingBoxIou')
  const { boxA, boxB, intersection } = report
  const left = Math.min(boxA.xMin, boxB.xMin)
  const top = Math.min(boxA.yMin, boxB.yMin)
  const width = Math.max(boxA.xMax, boxB.xMax) - left
  const height = Math.max(boxA.yMax, boxB.yMax) - top
  // The diagram is twice as wide as it is tall. Fit the boxes at a uniform scale.
  const factor = Math.min(0.9 / width, 0.45 / height)

  function position(box: IouReport['boxA']) {
    return {
      left: `${50 + (box.xMin - left - width / 2) * factor * 100}%`,
      top: `${50 + (box.yMin - top - height / 2) * factor * 200}%`,
      width: `${(box.xMax - box.xMin) * factor * 100}%`,
      height: `${(box.yMax - box.yMin) * factor * 200}%`,
    }
  }

  return (
    <figure className="space-y-2" aria-label={t('diagram')}>
      <div aria-hidden="true" className="relative aspect-[2/1] overflow-hidden rounded-md border bg-muted/30">
        <div style={position(boxA)} className="absolute bg-blue-500/15" />
        <div style={position(boxB)} className="absolute bg-orange-500/15" />
        {intersection && <div style={position(intersection)} className="absolute bg-violet-500/35" />}
        <div style={position(boxA)} className="absolute outline-2 outline-blue-600 dark:outline-blue-400" />
        <div style={position(boxB)} className="absolute outline-2 outline-dashed outline-orange-700 dark:outline-orange-400" />
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="w-4 border-t-2 border-blue-600 dark:border-blue-400" />{t('boxA')}</span>
        <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-orange-700 dark:border-orange-400" />{t('boxB')}</span>
        {intersection && <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-xs bg-violet-500/35" />{t('overlap')}</span>}
      </figcaption>
    </figure>
  )
}

export default function BoundingBoxIouCalculator() {
  const t = useTranslations('boundingBoxIou')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const inputA = useRef<HTMLInputElement>(null)
  const inputB = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof calculateBoxIou>>()
  const report = result?.ok ? result.report : undefined
  const error = result?.ok === false ? result : undefined
  const score = report && new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 14,
    notation: report.iou > 0 && report.iou < 0.0001 ? 'scientific' : 'standard',
  }).format(report.iou)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateBoxIou(input.a, input.b)
    setResult(next)
    if (!next.ok) (next.field === 'a' ? inputA : inputB).current?.focus()
  }

  function reset(values: typeof empty, calculate: boolean) {
    setInput(values)
    setResult(calculate ? calculateBoxIou(values.a, values.b) : undefined)
    inputA.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate autoComplete="off" className="space-y-4">
            <p id={hintId} className="text-sm text-muted-foreground">
              <bdi className="font-mono" dir="ltr">xMin yMin xMax yMax</bdi>{' '}{t('hint')}
            </p>
            {(['a', 'b'] as const).map(field => {
              const fieldId = `${id}-${field}`
              const invalid = error?.field === field
              return (
                <Field key={field} label={t(field === 'a' ? 'boxA' : 'boxB')} htmlFor={fieldId}>
                  <Input id={fieldId} ref={field === 'a' ? inputA : inputB} dir="ltr"
                    value={input[field]} required spellCheck={false} autoCapitalize="off" autoCorrect="off"
                    className="font-mono" aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
                    onChange={event => {
                      setInput({ ...input, [field]: event.currentTarget.value })
                      setResult(undefined)
                    }} />
                  {invalid && <div id={errorId}><ErrorMessage>
                    {t(`errors.${error.error}`, { limit: new Intl.NumberFormat(locale).format(boxInputLimit) })}
                  </ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example, true)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(empty, false)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status">
            {report ? <p className="wrap-anywhere text-xl font-semibold tabular-nums">
              <abbr title={t('iou')}>IoU</abbr> <bdi data-testid="iou-score">{score}</bdi>
            </p> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
          </div>
          {report && <>
            <OverlapDiagram report={report} />
            <dl className="grid grid-cols-2 gap-2">
              {(['areaA', 'areaB', 'intersectionArea', 'unionArea'] as const).map(metric => (
                <div key={metric} className="min-w-0 wrap-anywhere rounded-md border bg-muted/40 p-3">
                  <dt className="text-xs text-muted-foreground">{t(metric)}</dt>
                  <dd className="font-semibold tabular-nums"><bdi dir="ltr">{report[metric]}</bdi></dd>
                </div>
              ))}
            </dl>
            <Output value={JSON.stringify(report, null, 2)} label={t('report')}
              filename="bounding-box-iou.json" mimeType="application/json" textareaClassName="h-64 field-sizing-fixed" />
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
