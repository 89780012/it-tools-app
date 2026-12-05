import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTheme } from 'next-themes'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ErrorMessage, Field, Output, Panel, Workbench } from '@/components/tools/workbench'
import { calculateLinearRegression, type RegressionReport } from '@/lib/linear-regression-calculator'

const id = 'linear-regression-calculator'
const example = '1, 2\n2, 4\n3, 3\n4, 6\n5, 5'
const mobileActions = 'max-sm:rtl:pr-10'

function RegressionPlot({ report }: { report: RegressionReport }) {
  const t = useTranslations('linearRegression')
  const locale = useLocale()
  const { resolvedTheme } = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const { observations } = report

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return

    const { width, height } = element
    const leftEdge = 114
    const rightEdge = width - 28
    const topEdge = 29
    const bottomEdge = height - 59
    const xs = observations.map(point => point.x)
    const ys = observations.flatMap(point => [point.y, point.fittedY])
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const x = (value: number) => leftEdge + 8 + (value - minX) / (maxX - minX) * (rightEdge - leftEdge - 16)
    const y = (value: number) => maxY === minY
      ? (topEdge + bottomEdge) / 2
      : bottomEdge - 8 - (value - minY) / (maxY - minY) * (bottomEdge - topEdge - 16)
    const dark = resolvedTheme === 'dark'
    const axisColor = dark ? '#94a3b8' : '#64748b'

    context.clearRect(0, 0, width, height)
    context.strokeStyle = axisColor
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(leftEdge, topEdge)
    context.lineTo(leftEdge, bottomEdge)
    context.lineTo(rightEdge, bottomEdge)
    context.stroke()

    const standard = new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 })
    const scientific = new Intl.NumberFormat(locale, { maximumSignificantDigits: 5, notation: 'scientific' })
    context.font = '23px system-ui'
    context.fillStyle = axisColor
    context.textAlign = 'right'
    context.fillText('Y', leftEdge - 12, topEdge - 4)
    context.fillText(formatCoordinate(maxY, standard, scientific), leftEdge - 12, y(maxY) + 7, 94)
    if (minY !== maxY) {
      context.fillText(formatCoordinate(minY, standard, scientific), leftEdge - 12, y(minY) + 7, 94)
    }
    context.textAlign = 'left'
    context.fillText(formatCoordinate(minX, standard, scientific), leftEdge, height - 23, 150)
    context.textAlign = 'center'
    context.fillText('X', (leftEdge + rightEdge) / 2, height - 23)
    context.textAlign = 'right'
    context.fillText(formatCoordinate(maxX, standard, scientific), rightEdge, height - 23, 150)

    const left = observations[xs.indexOf(minX)]
    const right = observations[xs.indexOf(maxX)]
    context.strokeStyle = dark ? '#5eead4' : '#0f766e'
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(x(left.x), y(left.fittedY))
    context.lineTo(x(right.x), y(right.fittedY))
    context.stroke()

    context.fillStyle = dark ? '#a5b4fc' : '#4338ca'
    for (const point of observations) {
      context.beginPath()
      context.arc(x(point.x), y(point.y), 5, 0, 2 * Math.PI)
      context.fill()
    }
  }, [locale, observations, resolvedTheme])

  return (
    <figure className="space-y-2 max-sm:pr-9">
      <canvas
        ref={canvas}
        role="img"
        aria-label={t('chart')}
        width={500}
        height={300}
        className="block h-auto w-full rounded-md border bg-background"
      />
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2 rounded-full bg-indigo-700 dark:bg-indigo-300" />
          {t('points')}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="h-0.5 w-3 bg-teal-700 dark:bg-teal-300" />
          {t('fit')}
        </span>
      </figcaption>
    </figure>
  )
}

function formatCoordinate(value: number, standard: Intl.NumberFormat, scientific: Intl.NumberFormat) {
  const magnitude = Math.abs(value)
  return magnitude >= 1e9 || (magnitude > 0 && magnitude < 1e-4) ? scientific.format(value) : standard.format(value)
}

export default function LinearRegressionCalculator() {
  const t = useTranslations('linearRegression')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const fieldId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const [input, setInput] = useState('')
  const [result, setResult] = useState<ReturnType<typeof calculateLinearRegression>>()
  const failure = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const reportText = useMemo(() => report ? JSON.stringify(report, null, 2) : '', [report])
  const standard = useMemo(() => new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 }), [locale])
  const scientific = useMemo(() => new Intl.NumberFormat(locale, { maximumSignificantDigits: 8, notation: 'scientific' }), [locale])

  function reset(next: string) {
    setInput(next)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateLinearRegression(input)
    setResult(next)
    if (!next.ok) field.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field htmlFor={fieldId} label={t('coordinates')}>
              <p id={`${fieldId}-hint`} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea
                id={fieldId}
                ref={field}
                value={input}
                onChange={event => reset(event.target.value)}
                aria-invalid={Boolean(failure) || undefined}
                aria-describedby={failure ? `${fieldId}-hint ${fieldId}-error` : `${fieldId}-hint`}
                className="h-48 field-sizing-fixed font-mono"
                dir="ltr"
                spellCheck={false}
              />
            </Field>
            {failure && (
              <div id={`${fieldId}-error`}>
                <ErrorMessage>
                  {t(`errors.${failure.error}`, 'line' in failure ? { line: standard.format(failure.line) } : undefined)}
                </ErrorMessage>
              </div>
            )}
            <div className={`flex flex-wrap gap-2 ${mobileActions}`}>
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <div role="status">
            {report ? (
              <dl className="grid grid-cols-2 gap-2">
                {(['pointCount', 'slope', 'intercept', 'rSquared'] as const).map(key => (
                  <div key={key} className="min-w-0 rounded-md border p-3">
                    <dt className="text-sm text-muted-foreground">{t(key)}</dt>
                    <dd className="break-words font-medium">
                      {report[key] === null ? t('undefined') : <bdi>{formatCoordinate(report[key], standard, scientific)}</bdi>}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
          </div>
          {report && (
            <>
              <RegressionPlot report={report} />
              <Output value={reportText} filename="linear-regression.json" label={t('report')} actionsClassName={mobileActions} fixedHeight />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
