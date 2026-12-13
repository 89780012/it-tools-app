import { useState, type CSSProperties, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateSvgViewBox, svgAlignments, svgFitModes, svgViewBoxInputLimit, type SvgViewBoxInput } from '@/lib/svg-viewbox-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'svg-viewbox-calculator'
const blank: SvgViewBoxInput = { viewBox: '', width: '', height: '', fit: 'meet', alignment: 'xMidYMid' }
const example: SvgViewBoxInput = { ...blank, viewBox: '-20 -10 120 60', width: '240', height: '180' }
const selectClass = 'border-input bg-background h-9 w-full min-w-0 rounded-md border px-2 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50'

function previewBox(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` }
}

function FitPreview({ box, viewport, caption }: {
  box: { x: number; y: number; width: number; height: number }
  viewport: { width: number; height: number }
  caption: string
}) {
  const x = Math.min(0, box.x)
  const y = Math.min(0, box.y)
  const width = Math.max(viewport.width, box.width)
  const height = Math.max(viewport.height, box.height)
  const frameWidth = Math.min(1, width / height / (5 / 3))
  const frameHeight = Math.min(1, (5 / 3) * height / width)
  const viewportStyle = previewBox(-x / width, -y / height, viewport.width / width, viewport.height / height)

  return (
    <figure className="space-y-2">
      <div aria-hidden="true" className="relative mx-auto aspect-[5/3] max-w-xs" dir="ltr">
        <div className="absolute" style={previewBox((1 - frameWidth) / 2, (1 - frameHeight) / 2, frameWidth, frameHeight)}>
          <div className="absolute bg-muted" style={viewportStyle} />
          <div className="absolute bg-primary/15" style={previewBox((box.x - x) / width, (box.y - y) / height, box.width / width, box.height / height)} />
          <div className="absolute bg-primary/25" style={previewBox(
            (Math.max(0, box.x) - x) / width, (Math.max(0, box.y) - y) / height,
            Math.min(box.width, viewport.width) / width, Math.min(box.height, viewport.height) / height,
          )} />
          <div className="absolute ring-2 ring-inset ring-primary" style={viewportStyle} />
        </div>
      </div>
      <figcaption className="text-xs text-muted-foreground">{caption}</figcaption>
    </figure>
  )
}

export default function SvgViewBoxCalculator() {
  const locale = useLocale()
  const t = useTranslations('svgViewBox')
  const shared = useTranslations('workbench')
  const [input, setInput] = useState(blank)
  const [submission, setSubmission] = useState<ReturnType<typeof calculateSvgViewBox>>()
  const result = submission?.ok ? submission : undefined
  const error = submission?.ok === false ? submission : undefined
  const numbers = new Intl.NumberFormat(locale, { maximumSignificantDigits: 9 })

  function update(next: SvgViewBoxInput) {
    setInput(next)
    setSubmission(undefined)
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateSvgViewBox(input)
    setSubmission(next)
    if (!next.ok) {
      const control = event.currentTarget.elements.namedItem(next.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  const report = result?.report

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={calculate}>
            <div className="grid gap-4 sm:grid-cols-2">
              {(['viewBox', 'width', 'height'] as const).map(field => {
                const invalid = field === error?.field
                const describedBy = [
                  field === 'viewBox' && `${id}-hint`,
                  invalid && `${id}-error`,
                ].filter(Boolean).join(' ')
                return (
                  <div key={field} className={field === 'viewBox' ? 'sm:col-span-2' : undefined}>
                    <Field label={t(field)} htmlFor={`${id}-${field}`}>
                      <Input id={`${id}-${field}`} name={field} dir="ltr" maxLength={svgViewBoxInputLimit}
                        autoComplete="off" spellCheck={false} value={input[field]}
                        aria-invalid={invalid || undefined} aria-describedby={describedBy || undefined}
                        onChange={event => update({ ...input, [field]: event.target.value })} />
                      {field === 'viewBox' && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t('hint')}</p>}
                      {invalid && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${error.error}`)}</ErrorMessage></div>}
                    </Field>
                  </div>
                )
              })}
              <Field label={t('fit')} htmlFor={`${id}-fit`}>
                <select id={`${id}-fit`} className={selectClass} value={input.fit}
                  onChange={event => update({ ...input, fit: event.target.value as SvgViewBoxInput['fit'] })}>
                  {svgFitModes.map(fit => <option key={fit} value={fit}>{t(`modes.${fit}`)}</option>)}
                </select>
              </Field>
              <Field label={t('alignment')} htmlFor={`${id}-alignment`}>
                <select id={`${id}-alignment`} dir="ltr" className={selectClass} value={input.alignment} disabled={input.fit === 'none'}
                  onChange={event => update({ ...input, alignment: event.target.value as SvgViewBoxInput['alignment'] })}>
                  {svgAlignments.map(alignment => <option key={alignment}>{alignment}</option>)}
                </select>
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={event => {
                update(blank)
                const control = event.currentTarget.form?.elements.namedItem('viewBox')
                if (control instanceof HTMLInputElement) control.focus()
              }}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status" className="space-y-3">
            {report ? (
              <>
                <code dir="ltr" className="block wrap-anywhere rounded-md bg-muted p-2 text-sm">
                  {`viewBox="${Object.values(report.viewBox).join(' ')}" preserveAspectRatio="${report.preserveAspectRatio}"`}
                </code>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">{t('scale')}</dt>
                    <dd className="wrap-anywhere font-mono" data-testid="svg-viewbox-scale">
                      <bdi dir="ltr">{numbers.format(report.matrix[0])} × {numbers.format(report.matrix[3])}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">{t('visible')}</dt>
                    <dd className="wrap-anywhere font-mono">
                      <bdi dir="ltr">{Object.values(report.visibleViewBox).map(value => numbers.format(value)).join(' / ')}</bdi>
                    </dd>
                  </div>
                </dl>
              </>
            ) : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
          </div>
          {result && (
            <>
              <FitPreview box={result.preview} viewport={result.report.viewport} caption={t('preview')} />
              <Output label={t('report')} value={JSON.stringify(result.report, null, 2)} filename="svg-viewbox.json"
                mimeType="application/json" fixedHeight textareaClassName="whitespace-pre [overflow-wrap:normal]" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
