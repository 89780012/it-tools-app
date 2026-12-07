import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslations } from '@/i18n/compat'
import { JSON_INSPECTION_LIMITS } from '@/lib/json-duplicate-keys'
import { generateJsonlSchema, JSONL_SCHEMA_EXAMPLE, type SchemaGenerationResult } from '@/lib/jsonl-schema-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'jsonl-schema-generator'
const editorClass = 'h-64 min-w-0 field-sizing-fixed font-mono md:h-80'

export default function JsonlSchemaGenerator() {
  const t = useTranslations('jsonlSchemaGenerator')
  const shared = useTranslations('workbench')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [requireCommon, setRequireCommon] = useState(true)
  const [result, setResult] = useState<SchemaGenerationResult>()
  const error = result?.ok === false ? result : undefined

  useEffect(() => {
    if (error) inputRef.current?.focus()
  }, [error])

  function run(value: string) {
    setResult(generateJsonlSchema(value, requireCommon))
  }

  return (
    <Workbench toolId={id}>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault()
            run(source)
          }}>
            <Field label={t('sample')} htmlFor={`${id}-input`}>
              <Textarea
                id={`${id}-input`}
                ref={inputRef}
                className={editorClass}
                dir="ltr"
                spellCheck={false}
                autoCapitalize="off"
                value={source}
                onChange={event => {
                  setSource(event.target.value)
                  setResult(undefined)
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
              />
              <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t('hint', JSON_INSPECTION_LIMITS)}</p>
              {error && <div id={`${id}-error`}>
                <ErrorMessage>{t(`errors.${error.error}`, { ...JSON_INSPECTION_LIMITS, line: error.line ?? 1, column: error.column ?? 1 })}</ErrorMessage>
              </div>}
            </Field>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={requireCommon} className="size-4 shrink-0 accent-primary" onChange={event => {
                setRequireCommon(event.target.checked)
                setResult(undefined)
              }} />
              <span>{t('requireCommon')}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                setSource(JSONL_SCHEMA_EXAMPLE)
                run(JSONL_SCHEMA_EXAMPLE)
                inputRef.current?.focus()
              }}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                setSource('')
                setRequireCommon(true)
                setResult(undefined)
                inputRef.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {result?.ok ? t('ready', { count: result.sampleCount }) : t('empty')}
          </p>
          {result?.ok && <Output
            key={result.output}
            value={result.output}
            label={t('schema')}
            filename="schema.json"
            mimeType="application/schema+json"
            textareaClassName={editorClass}
          />}
        </Panel>
      </div>
    </Workbench>
  )
}
