import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  canonicalizeJson,
  JsonCanonicalizerError,
  JSON_CANONICALIZER_MAX_DEPTH,
  JSON_CANONICALIZER_MAX_INPUT,
  JSON_CANONICALIZER_MAX_OUTPUT,
} from '@/lib/json-canonicalizer'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const example =
  '{"z":1E+30,"items":[{"b":2,"a":1},3],"10":"ten","2":"two","a":333333333.33333329}'

export function JsonCanonicalizer() {
  const t = useTranslations('jsonCanonicalizer')
  const w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState<JsonCanonicalizerError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)

  function canonicalize(event: FormEvent) {
    event.preventDefault()
    try {
      setOutput(canonicalizeJson(input))
      setError(undefined)
    } catch (caught) {
      if (!(caught instanceof JsonCanonicalizerError)) throw caught
      setOutput('')
      setError(caught)
      inputRef.current?.focus()
    }
  }

  function clear() {
    setInput('')
    setOutput('')
    setError(undefined)
    inputRef.current?.focus()
  }

  return (
    <Workbench toolId="json-canonicalizer">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form className="space-y-4" onSubmit={canonicalize}>
            <Field label={t('input')} htmlFor="canonicalizer-input">
              <Textarea
                id="canonicalizer-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-72 font-mono text-sm"
                value={input}
                aria-invalid={!!error}
                aria-describedby={`canonicalizer-hint${error ? ' canonicalizer-error' : ''}`}
                onChange={event => {
                  setInput(event.target.value)
                  setOutput('')
                  setError(undefined)
                }}
              />
              <p id="canonicalizer-hint" className="text-sm text-muted-foreground">
                {t('hint', {
                  input: JSON_CANONICALIZER_MAX_INPUT,
                  depth: JSON_CANONICALIZER_MAX_DEPTH,
                  output: JSON_CANONICALIZER_MAX_OUTPUT,
                })}
              </p>
            </Field>
            <div id="canonicalizer-error">
              <ErrorMessage>
                {error && t(error.code, {
                  input: JSON_CANONICALIZER_MAX_INPUT,
                  depth: JSON_CANONICALIZER_MAX_DEPTH,
                  output: JSON_CANONICALIZER_MAX_OUTPUT,
                })}
              </ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('canonicalize')}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(example)
                  setOutput('')
                  setError(undefined)
                  inputRef.current?.focus()
                }}
              >
                {w('example')}
              </Button>
              <Button type="button" variant="ghost" onClick={clear}>
                {w('clear')}
              </Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <div aria-live="polite">
            {output ? (
              <Output
                key={output}
                value={output}
                label={t('output')}
                filename="canonical.json"
                mimeType="application/json"
              />
            ) : (
              <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t('rules')}</p>
        </Panel>
      </div>
    </Workbench>
  )
}
