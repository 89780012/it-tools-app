import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { expandUriTemplate, UriTemplateError, uriTemplateExample } from '@/lib/uri-template-expander'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'uri-template-expander'
const emptyInputs = { template: '', variables: '' }
const fields = ['template', 'variables'] as const
type Outcome = ReturnType<typeof expandUriTemplate> | UriTemplateError['issue']

export function UriTemplateExpander() {
  const t = useTranslations('uriTemplate')
  const w = useTranslations('workbench')
  const [inputs, setInputs] = useState(emptyInputs)
  const [outcome, setOutcome] = useState<Outcome>()
  const controls = useRef<Partial<Record<(typeof fields)[number], HTMLTextAreaElement | null>>>({})
  const error = outcome && 'field' in outcome ? outcome : undefined
  const result = outcome && 'uri' in outcome ? outcome : undefined
  const numbers = new Intl.NumberFormat(useLocale(), { useGrouping: false })
  let location: Record<string, string> | undefined
  if (error?.field === 'template' && error.position) location = { position: numbers.format(error.position) }
  if (error?.field === 'variables' && error.line && error.column) {
    location = { line: numbers.format(error.line), column: numbers.format(error.column) }
  }

  function reset(next: typeof emptyInputs) {
    setInputs(next)
    setOutcome(undefined)
    controls.current.template?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      setOutcome(expandUriTemplate(inputs.template, inputs.variables))
    } catch (caught) {
      if (!(caught instanceof UriTemplateError)) throw caught
      setOutcome(caught.issue)
      controls.current[caught.issue.field]?.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const invalid = error?.field === field
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <Textarea id={fieldId} value={inputs[field]} dir="ltr" spellCheck={false} autoComplete="off"
                    ref={element => { controls.current[field] = element }}
                    aria-required={field === 'template' || undefined} aria-invalid={invalid}
                    aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ''}`}
                    className={field === 'template'
                      ? 'h-28 field-sizing-fixed font-mono leading-5 sm:h-24'
                      : 'h-56 field-sizing-fixed font-mono leading-5 sm:h-48'}
                    onChange={event => {
                      setInputs(current => ({ ...current, [field]: event.target.value }))
                      setOutcome(undefined)
                    }} />
                  <p id={`${fieldId}-hint`} className="text-xs leading-relaxed text-muted-foreground">{t(`${field}Hint`)}</p>
                  {invalid && <div id={`${fieldId}-error`}><ErrorMessage>{t(`errors.${error.code}`, location)}</ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('expand')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(uriTemplateExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {t(result ? (result.uri ? 'ready' : 'emptyResult') : 'waiting')}
          </p>
          {result && (
            <>
              <Output label={t('output')} value={result.uri} filename="expanded-uri.txt" allowEmpty
                fixedHeight textareaClassName="h-28 min-h-28" />
              {result.omitted.length > 0 && (
                <details className="rounded-md border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">{t('omitted', { count: numbers.format(result.omitted.length) })}</summary>
                  <p className="mt-2 wrap-anywhere font-mono text-xs text-muted-foreground"><bdi dir="ltr">{result.omitted.join(', ')}</bdi></p>
                </details>
              )}
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
