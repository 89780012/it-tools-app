import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslations } from '@/i18n/compat'
import { convertSpreadsheetColumns } from '@/lib/spreadsheet-column-converter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const toolId = 'spreadsheet-column-converter'
const sourceId = `${toolId}-source`
const hintId = `${toolId}-hint`
const errorId = `${toolId}-error`
const example = 'A\n27\nZ:AB\n702:704\nXFD'

export function SpreadsheetColumnConverter() {
  const text = useTranslations('spreadsheetColumns')
  const shared = useTranslations('workbench')
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof convertSpreadsheetColumns> | null>(null)
  const error = result && !result.ok ? result : null
  const output = result?.ok ? result : null

  function replaceSource(value: string) {
    setSource(value)
    setResult(null)
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const converted = convertSpreadsheetColumns(source)
    setResult(converted)
    if (!converted.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={toolId}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={convert} className="space-y-4">
            <Field label={text('source')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{text('hint')}</p>
              <Textarea
                id={sourceId}
                ref={input}
                dir="ltr"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                className="h-64 field-sizing-fixed font-mono"
                value={source}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                onChange={event => replaceSource(event.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{text('convert')}</Button>
              <Button type="button" variant="outline" onClick={() => replaceSource(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => replaceSource('')}>{shared('clear')}</Button>
            </div>
            {error && (
              <div id={errorId}>
                <ErrorMessage>{text(`errors.${error.code}`, 'line' in error ? { line: error.line } : {})}</ErrorMessage>
              </div>
            )}
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <Output key={output ? 'ready' : 'empty'} value={output?.output ?? ''} filename="spreadsheet-columns.txt" label={text('output')} fixedHeight />
          <p role="status" className="text-sm text-muted-foreground">
            {output ? text('summary', { count: output.count }) : ''}
          </p>
        </Panel>
      </div>
    </Workbench>
  )
}
