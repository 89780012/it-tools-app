import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculatePolygonArea, polygonExample, polygonLimits, type PolygonReport } from '@/lib/polygon-area'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'polygon-area-calculator'
const sourceId = `${id}-source`
const actionClass = 'flex flex-wrap gap-2 pr-10 sm:pr-14'

function PolygonPreview({ report }: { report: PolygonReport }) {
  const t = useTranslations('polygonArea')
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const { vertices, centroid } = report
    const xs = vertices.map(point => point.x)
    const ys = vertices.map(point => point.y)
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const extentX = Math.max(...xs) - minX
    const extentY = Math.max(...ys) - minY

    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width < 32 || height < 32) return
      const pixelRatio = window.devicePixelRatio
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      context.scale(canvas.width / width, canvas.height / height)

      const scale = Math.min((width - 24) / extentX, (height - 24) / extentY)
      const left = (width - extentX * scale) / 2
      const bottom = (height + extentY * scale) / 2
      const screenX = (x: number) => left + (x - minX) * scale
      const screenY = (y: number) => bottom - (y - minY) * scale

      context.beginPath()
      context.moveTo(screenX(vertices[0].x), screenY(vertices[0].y))
      for (const { x, y } of vertices.slice(1)) context.lineTo(screenX(x), screenY(y))
      context.closePath()
      context.fillStyle = 'rgba(59, 130, 246, 0.18)'
      context.fill()
      context.strokeStyle = '#3b82f6'
      context.lineWidth = 2
      context.lineJoin = 'round'
      context.stroke()

      context.beginPath()
      context.arc(screenX(centroid.x), screenY(centroid.y), 4, 0, 2 * Math.PI)
      context.fillStyle = '#fb923c'
      context.fill()
      context.strokeStyle = '#7c2d12'
      context.lineWidth = 1
      context.stroke()
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [report])

  return (
    <figure className="space-y-2">
      <div className="relative aspect-[2/1] overflow-hidden rounded-md border bg-muted/35">
        <canvas ref={ref} aria-hidden="true" className="absolute inset-0 block size-full" />
      </div>
      <figcaption className="text-sm text-muted-foreground">{t('preview')}</figcaption>
    </figure>
  )
}

export default function PolygonAreaCalculator() {
  const t = useTranslations('polygonArea')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale(), { maximumSignificantDigits: 12 })
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof calculatePolygonArea>>()
  const report = result?.ok ? result.report : undefined
  const issue = result?.ok === false ? result : undefined
  const limits = {
    characters: numbers.format(polygonLimits.characters),
    vertices: numbers.format(polygonLimits.vertices),
    coordinate: numbers.format(polygonLimits.coordinate),
    places: numbers.format(polygonLimits.places),
  }

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    sourceRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculated = calculatePolygonArea(source)
    setResult(calculated)
    if (!calculated.ok) sourceRef.current?.focus()
  }

  const error = issue && t(`errors.${issue.error}`, {
    ...limits,
    line: 'line' in issue ? numbers.format(issue.line) : '',
    other: 'other' in issue ? numbers.format(issue.other) : '',
  })

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={sourceRef} value={source} required dir="ltr" spellCheck={false}
                autoComplete="off" autoCapitalize="off" autoCorrect="off"
                aria-invalid={Boolean(issue) || undefined}
                aria-describedby={`${sourceId}-hint${issue ? ` ${id}-error` : ''}`}
                onChange={event => update(event.currentTarget.value)}
                className="h-48 scroll-mt-24 resize-y field-sizing-fixed font-mono" />
              <p id={`${sourceId}-hint`} className="text-sm text-muted-foreground">
                <bdi dir="ltr" className="font-mono">x,y</bdi>{' '}{t('hint', limits)}
              </p>
            </Field>
            {error && <div id={`${id}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className={actionClass}>
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(polygonExample)}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3 rtl:max-sm:*:pr-12">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { count: numbers.format(report.vertexCount), direction: t(report.orientation) }) : t('waiting')}
          </p>
          {report && (
            <>
              <dl className="grid gap-2 sm:grid-cols-2">
                <div className="min-w-0 rounded-md border bg-muted/30 p-3">
                  <dt className="text-sm text-muted-foreground">{t('area')}</dt>
                  <dd className="wrap-anywhere text-lg font-semibold tabular-nums"><bdi dir="ltr">{report.area}</bdi></dd>
                </div>
                <div className="min-w-0 rounded-md border bg-muted/30 p-3">
                  <dt className="text-sm text-muted-foreground">{t('perimeter')}</dt>
                  <dd className="wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{numbers.format(report.perimeter)}</bdi></dd>
                </div>
                <div className="min-w-0 rounded-md border bg-muted/30 p-3 sm:col-span-2">
                  <dt className="text-sm text-muted-foreground">{t('centroid')}</dt>
                  <dd className="flex flex-wrap gap-x-4 text-lg font-semibold tabular-nums">
                    <bdi dir="ltr" className="wrap-anywhere">x = {numbers.format(report.centroid.x)}</bdi>
                    <bdi dir="ltr" className="wrap-anywhere">y = {numbers.format(report.centroid.y)}</bdi>
                  </dd>
                </div>
              </dl>
              <PolygonPreview report={report} />
              <Output value={JSON.stringify(report, null, 2)} filename="polygon-measurements.json" mimeType="application/json"
                label={t('report')} showPreview={false} actionsClassName={`${actionClass} rtl:max-sm:pr-0`} />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
