import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculatePaperLayout, paperLayoutExample, paperLayoutFields, paperLayoutLimit, paperPreviewLimit,
  type PaperLayoutInput, type PaperLayoutReport,
} from '@/lib/paper-sheet-layout-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'paper-sheet-layout-calculator'
const hintId = `${id}-hint`
const errorId = `${id}-error`
const orientations = ['original', 'rotated'] as const
const metrics = ['columns', 'rows', 'count'] as const
const emptyInput: PaperLayoutInput = {
  sheetWidth: '', sheetHeight: '', pieceWidth: '', pieceHeight: '', margin: '', gap: '',
}

function SheetPreview({ report, heading }: { report: PaperLayoutReport; heading: string }) {
  const { bestOrientation, sheetWidthMm, sheetHeightMm, pieceWidthMm, pieceHeightMm, gapMm, marginMm } = report
  if (!bestOrientation) return null
  const { columns, rows, count } = report[bestOrientation]
  const [width, height] = bestOrientation === 'original' ? [pieceWidthMm, pieceHeightMm] : [pieceHeightMm, pieceWidthMm]
  const usedWidth = width * columns + gapMm * (columns - 1)
  const usedHeight = height * rows + gapMm * (rows - 1)

  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-medium">{heading}</figcaption>
      <div aria-hidden="true" data-testid="sheet-preview" className="relative mx-auto rounded-sm bg-muted ring-1 ring-border"
        style={{ aspectRatio: `${sheetWidthMm} / ${sheetHeightMm}`, width: `min(100%, ${260 * sheetWidthMm / sheetHeightMm}px)` }}>
        <div className="absolute grid" style={{
          insetInlineStart: `${100 * marginMm / sheetWidthMm}%`,
          top: `${100 * marginMm / sheetHeightMm}%`,
          width: `${100 * usedWidth / sheetWidthMm}%`,
          height: `${100 * usedHeight / sheetHeightMm}%`,
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          columnGap: `${100 * gapMm / usedWidth}%`,
          rowGap: `${100 * gapMm / usedHeight}%`,
        }}>
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="bg-primary/20 shadow-[inset_0_0_0_1px_var(--primary)]" />
          ))}
        </div>
      </div>
    </figure>
  )
}

export default function PaperSheetLayoutCalculator() {
  const t = useTranslations('paperSheetLayout')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const firstInput = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState(emptyInput)
  const [result, setResult] = useState<ReturnType<typeof calculatePaperLayout>>()
  const failure = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const fit = report?.bestOrientation ? report[report.bestOrientation].count : 0
  const max = number.format(paperLayoutLimit)

  function fill(values: PaperLayoutInput) {
    setInput(values)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculatePaperLayout(input)
    setResult(next)
    if (!next.ok) {
      const field = event.currentTarget.elements.namedItem(next.field)
      if (field instanceof HTMLInputElement) field.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            <div className="grid grid-cols-2 items-end gap-3">
              {paperLayoutFields.map(field => {
                const fieldId = `${id}-${field}`
                const invalid = failure?.field === field
                return (
                  <Field key={field} label={t(`fields.${field}`)} htmlFor={fieldId}>
                    <Input id={fieldId} name={field} ref={field === 'sheetWidth' ? firstInput : undefined}
                      dir="ltr" inputMode="decimal" required value={input[field]}
                      aria-invalid={invalid || undefined}
                      aria-describedby={invalid ? errorId : field === 'sheetWidth' ? hintId : undefined}
                      onChange={event => {
                        setInput({ ...input, [field]: event.currentTarget.value })
                        setResult(undefined)
                      }} />
                  </Field>
                )
              })}
            </div>
            {failure && <div id={errorId}><ErrorMessage>{t(`errors.${failure.error}`, { max })}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => fill(paperLayoutExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => fill(emptyInput)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground" data-testid="sheet-summary">
            {report?.bestOrientation
              ? t('best', { orientation: t(report.bestOrientation), count: number.format(fit) })
              : t(report ? 'noFit' : 'empty')}
          </p>
          {report && (
            <>
              <table className="w-full text-start text-sm">
                <caption className="sr-only">{t('comparison')}</caption>
                <thead>
                  <tr className="border-b">
                    <th scope="col" className="pb-2 pe-1 text-start hyphens-auto">{t('orientation')}</th>
                    {metrics.map(metric => (
                      <th key={metric} scope="col" className="pb-2 ps-1 text-end hyphens-auto">{t(metric)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {orientations.map(orientation => (
                    <tr key={orientation} className="border-b last:border-b-0">
                      <th scope="row" className="py-2 pe-1 text-start font-normal wrap-anywhere">{t(orientation)}</th>
                      {metrics.map(metric => (
                        <td key={metric} className="py-2 ps-1 text-end tabular-nums wrap-anywhere">
                          {number.format(report[orientation][metric])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {fit > paperPreviewLimit
                ? <p className="text-sm text-muted-foreground">{t('previewLimit', { limit: number.format(paperPreviewLimit) })}</p>
                : <SheetPreview report={report} heading={t('preview')} />}
              <Output showPreview={false} label={t('report')}
                value={JSON.stringify(report, null, 2)} filename="paper-sheet-layout.json" mimeType="application/json" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
