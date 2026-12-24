import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { convertFixedWidthToCsv } from '@/lib/fixed-width-to-csv'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'fixed-width-to-csv'
const fields = ['layout', 'source'] as const
const initialInput = { layout: '', source: '', trimPadding: true }
const example = {
  ...initialInput,
  layout: 'SKU: 12\nQTY: 4\nLOT: 8',
  source: [
    ['SKU-014', '0012', 'R,42'],
    ['SKU-208', '0025', 'B"12'],
    ['SKU-560', '0003', 'A07'],
  ].map(([sku, qty, lot]) => sku.padEnd(12) + qty + lot.padEnd(8)).join('\n'),
}

export default function FixedWidthToCsv() {
  const t = useTranslations('fixedWidthToCsv')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const layoutRef = useRef<HTMLTextAreaElement>(null)
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const [input, setInput] = useState(initialInput)
  const [result, setResult] = useState<ReturnType<typeof convertFixedWidthToCsv>>()
  const issue = result?.ok === false ? result.issue : undefined
  const report = result?.ok ? result : undefined
  const number = new Intl.NumberFormat(locale)

  function update(next: typeof input) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: typeof input) {
    update(next)
    layoutRef.current?.focus()
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = convertFixedWidthToCsv(input.layout, input.source, input.trimPadding)
    setResult(next)
    if (!next.ok) (next.issue.field === 'layout' ? layoutRef : sourceRef).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={convert} noValidate>
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const invalid = issue?.field === field
              const hintId = `${fieldId}-hint`
              const errorId = `${fieldId}-error`
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <p id={hintId} className="text-sm text-muted-foreground">{t(`${field}Hint`)}</p>
                  <Textarea id={fieldId} ref={field === 'layout' ? layoutRef : sourceRef}
                    dir="ltr" required spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off"
                    value={input[field]} className="h-28 field-sizing-fixed font-mono"
                    aria-invalid={invalid || undefined}
                    aria-describedby={invalid ? `${hintId} ${errorId}` : hintId}
                    onChange={event => update({ ...input, [field]: event.currentTarget.value })} />
                  {invalid && <div id={errorId}><ErrorMessage>
                    {t(`errors.${field}.${issue.code}`, Object.fromEntries(
                      Object.entries(issue.values ?? {}).map(([key, value]) => [key, number.format(value)]),
                    ))}
                  </ErrorMessage></div>}
                </Field>
              )
            })}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={input.trimPadding} className="mt-0.5 size-4 shrink-0 accent-primary"
                onChange={event => update({ ...input, trimPadding: event.currentTarget.checked })} />
              {t('trimPadding')}
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(initialInput)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { rows: number.format(report.rows), columns: number.format(report.columns) }) : t('empty')}
          </p>
          {report && <Output value={report.csv} label={t('csv')} filename="fixed-width.csv"
            mimeType="text/csv;charset=utf-8" fixedHeight textareaClassName="whitespace-pre" />}
        </Panel>
      </div>
    </Workbench>
  )
}
