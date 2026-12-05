import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { ErrorMessage, Field, Output, Panel, Workbench } from '@/components/tools/workbench'
import { useLocale, useTranslations } from '@/i18n/compat'
import { generateGridAreas, gridAreasExample } from '@/lib/css-grid-areas-generator'

export default function CssGridAreasGenerator() {
  const t = useTranslations('cssGridAreas')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const id = useId()
  const input = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof generateGridAreas>>()
  const grid = result?.ok ? result : undefined
  const failure = result?.ok === false ? result : undefined

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = generateGridAreas(source)
    setResult(next)
    if (!next.ok) input.current?.focus()
  }

  let errorMessage: string | undefined
  if (failure) {
    switch (failure.error) {
      case 'width':
      case 'columns':
        errorMessage = t(`errors.${failure.error}`, { line: number.format(failure.line) })
        break
      case 'name':
        errorMessage = t('errors.name', { line: number.format(failure.line), column: number.format(failure.column) })
        break
      case 'rectangle':
        errorMessage = t('errors.rectangle', { name: `\u2066${failure.name}\u2069` })
        break
      default:
        errorMessage = t(`errors.${failure.error}`)
    }
  }
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  return (
    <Workbench toolId="css-grid-areas-generator">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field htmlFor={id} label={t('layout')}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea
                id={id}
                ref={input}
                value={source}
                onChange={event => update(event.target.value)}
                dir="ltr"
                wrap="off"
                autoCapitalize="off"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? `${hintId} ${errorId}` : hintId}
                className="h-44 field-sizing-fixed font-mono"
              />
            </Field>
            {errorMessage && <div id={errorId}><ErrorMessage>{errorMessage}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(gridAreasExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => update('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>

        <Panel title={shared('output')}>
          <p role="status" className="text-sm text-muted-foreground">
            {grid
              ? t('summary', { rows: number.format(grid.rows.length), columns: number.format(grid.rows[0].length) })
              : t('emptyResult')}
          </p>
          {grid && (
            <>
              <div className="space-y-2 max-sm:pr-10">
                <h2 id={`${id}-preview`} className="text-sm font-medium">{t('preview')}</h2>
                <div
                  role="region"
                  aria-labelledby={`${id}-preview`}
                  tabIndex={grid.rows[0].length >= 4 ? 0 : undefined}
                  dir="ltr"
                  className="overflow-x-auto rounded-md border bg-muted/40 p-2 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <div className="grid auto-rows-[minmax(2.5rem,auto)] gap-2" style={{
                    gridTemplateAreas: grid.template,
                    gridTemplateColumns: grid.columns,
                    minWidth: `${grid.rows[0].length * 3.25}rem`,
                  }}>
                    {grid.names.map(name => (
                      <div key={name} style={{ gridArea: name }}
                        className="grid min-w-0 place-items-center rounded border border-indigo-300 bg-indigo-100 p-1 text-center font-mono text-xs break-all text-indigo-950 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-100">
                        {name}
                      </div>
                    ))}
                    {grid.rows.flatMap((cells, row) => cells.map((name, column) => name === '.' && (
                      <div key={`${row}-${column}`} aria-hidden="true" style={{ gridRow: row + 1, gridColumn: column + 1 }}
                        className="rounded border border-dashed border-muted-foreground/50" />
                    )))}
                  </div>
                </div>
              </div>
              <Output value={grid.css} filename="grid-template-areas.css" label={t('css')} fixedHeight actionsClassName="max-sm:rtl:pr-10" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
