import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { applyUnifiedDiff, unifiedDiffExample, unifiedDiffTextLimit } from '@/lib/unified-diff-applier'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'unified-diff-applier'
const empty = { source: '', patch: '' }
const fields = ['source', 'patch'] as const
const metrics = ['hunks', 'added', 'removed'] as const

export default function UnifiedDiffApplier() {
  const t = useTranslations('unifiedDiffApplier')
  const w = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof applyUnifiedDiff>>()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const issue = result?.ok === false ? result.issue : undefined
  const invalidField = issue?.code === 'sourceLimit' ? 'source' : issue && 'patch'

  function update(next: typeof empty) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: typeof empty) {
    update(next)
    sourceRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = applyUnifiedDiff(input.source, input.patch)
    setResult(next)
    if (!next.ok) {
      const field = event.currentTarget.elements.namedItem(next.issue.code === 'sourceLimit' ? 'source' : 'patch')
      if (field instanceof HTMLTextAreaElement) field.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <Panel title={w('input')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 xl:grid-cols-2">
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const invalid = invalidField === field
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <Textarea
                    id={fieldId} name={field} dir="ltr" required={field === 'patch'}
                    ref={field === 'source' ? sourceRef : undefined}
                    spellCheck={false} autoCapitalize="off" autoComplete="off"
                    className={`field-sizing-fixed wrap-anywhere text-left font-mono md:h-52 ${field === 'source' ? 'h-28' : 'h-60'}`}
                    value={input[field]} onChange={event => update({ ...input, [field]: event.currentTarget.value })}
                    aria-invalid={invalid || undefined}
                    aria-describedby={`${fieldId}-hint${invalid ? ` ${id}-error` : ''}`}
                  />
                  <p id={`${fieldId}-hint`} className="text-sm text-muted-foreground">
                    {t(`${field}Hint`, { limit: number.format(unifiedDiffTextLimit) })}
                  </p>
                </Field>
              )
            })}
          </div>
          {issue && (
            <div id={`${id}-error`}>
              <ErrorMessage>{t(`errors.${issue.code}`, {
                limit: number.format(unifiedDiffTextLimit),
                ...('line' in issue && { line: number.format(issue.line) }),
                ...('sourceLine' in issue && { sourceLine: number.format(issue.sourceLine) }),
              })}</ErrorMessage>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('apply')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(unifiedDiffExample)}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => reset(empty)}>{w('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={w('result')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
        <p role="status" className="text-sm text-muted-foreground">
          {t(result?.ok ? 'applied' : 'waiting')}
        </p>
        {result?.ok && (
          <>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
              {metrics.map(metric => (
                <div key={metric} className="rounded-md border bg-muted/40 px-3 py-2">
                  <dt className="wrap-anywhere text-sm text-muted-foreground">{t(metric)}</dt>
                  <dd className="text-lg font-semibold tabular-nums" data-testid={`diff-${metric}`}>{number.format(result[metric])}</dd>
                </div>
              ))}
            </dl>
            <Output value={result.text} label={t('output')} filename="patched.txt" fixedHeight allowEmpty />
          </>
        )}
      </Panel>
    </Workbench>
  )
}
