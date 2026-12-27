import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { convertHtmlTableToCsv, tableCsvExample, tableCsvLimits } from '@/lib/html-table-to-csv'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'html-table-to-csv'
const htmlId = `${id}-html`
const tableId = `${id}-table`
const initialInput = { html: '', table: '1', protectFormulas: true }

export default function HtmlTableToCsv() {
  const t = useTranslations('htmlTableToCsv')
  const w = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(initialInput)
  const [result, setResult] = useState<ReturnType<typeof convertHtmlTableToCsv>>()
  const htmlRef = useRef<HTMLTextAreaElement>(null)
  const tableRef = useRef<HTMLInputElement>(null)
  const issue = result?.ok === false ? result : undefined
  const report = result?.ok ? result : undefined
  const limits = {
    html: number.format(tableCsvLimits.html),
    rows: number.format(tableCsvLimits.rows),
    columns: number.format(tableCsvLimits.columns),
  }
  const errorText = issue && t(`errors.${issue.code}`, {
    ...limits,
    ...('row' in issue && { row: number.format(issue.row) }),
    ...('tableCount' in issue && { count: number.format(issue.tableCount) }),
  })

  function update(next: typeof input) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: typeof input) {
    update(next)
    htmlRef.current?.focus()
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = convertHtmlTableToCsv(input.html, input.table, input.protectFormulas)
    setResult(next)
    if (!next.ok) (next.field === 'html' ? htmlRef : tableRef).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className="max-sm:*:px-3">
          <form className="space-y-4" onSubmit={convert} noValidate>
            <Field label={t('html')} htmlFor={htmlId}>
              <Textarea id={htmlId} ref={htmlRef} dir="ltr" required wrap="off" spellCheck={false}
                autoCapitalize="off" autoCorrect="off" className="h-40 field-sizing-fixed font-mono"
                value={input.html} onChange={event => update({ ...input, html: event.currentTarget.value })}
                aria-invalid={issue?.field === 'html' || undefined}
                aria-describedby={`${htmlId}-hint${issue?.field === 'html' ? ` ${htmlId}-error` : ''}`} />
              <p id={`${htmlId}-hint`} className="text-sm text-muted-foreground">{t('htmlHint', limits)}</p>
              {issue?.field === 'html' && <div id={`${htmlId}-error`}><ErrorMessage>{errorText}</ErrorMessage></div>}
            </Field>
            <Field label={t('table')} htmlFor={tableId}>
              <Input id={tableId} ref={tableRef} dir="ltr" inputMode="numeric" required className="w-28"
                value={input.table} onChange={event => update({ ...input, table: event.currentTarget.value })}
                aria-invalid={issue?.field === 'table' || undefined}
                aria-describedby={`${tableId}-hint${issue?.field === 'table' ? ` ${tableId}-error` : ''}`} />
              <p id={`${tableId}-hint`} className="text-sm text-muted-foreground">{t('tableHint')}</p>
              {issue?.field === 'table' && <div id={`${tableId}-error`}><ErrorMessage>{errorText}</ErrorMessage></div>}
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={input.protectFormulas} className="mt-0.5 size-4 shrink-0 accent-primary"
                onChange={event => update({ ...input, protectFormulas: event.currentTarget.checked })} />
              {t('protect')}
            </label>
            <div className="flex flex-wrap gap-2 max-sm:pr-12">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={() => reset({ ...initialInput, html: tableCsvExample })}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(initialInput)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className="max-sm:*:px-3">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', {
              table: number.format(report.table), count: number.format(report.tableCount),
              rows: number.format(report.rows), columns: number.format(report.columns),
            }) : t('waiting')}
          </p>
          {report && <Output value={report.csv} label={t('csv')} filename="html-table.csv"
            mimeType="text/csv;charset=utf-8" fixedHeight textareaClassName="whitespace-pre"
            actionsClassName="max-sm:pr-12" />}
        </Panel>
      </div>
    </Workbench>
  )
}
