import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { formatGraphql, graphqlExample, graphqlTextLimit } from '@/lib/graphql-formatter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'graphql-formatter'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const indentId = `${id}-indent`

export default function GraphqlFormatter() {
  const t = useTranslations('graphqlFormatter')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceInput = useRef<HTMLTextAreaElement>(null)
  const revision = useRef(0)
  const [source, setSource] = useState('')
  const [indent, setIndent] = useState<2 | 4>(2)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Awaited<ReturnType<typeof formatGraphql>>>()
  const failure = result?.ok === false ? result : undefined
  const sourceError = failure && failure.error !== 'unavailable'
  const hint = t('hint', { limit: numbers.format(graphqlTextLimit) })

  useEffect(() => () => { revision.current++ }, [])

  function resetResult() {
    revision.current++
    setResult(undefined)
    setBusy(false)
  }

  function updateSource(value: string) {
    setSource(value)
    resetResult()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const token = ++revision.current
    setResult(undefined)
    setBusy(true)
    const next = await formatGraphql(source, indent)
    if (token !== revision.current) return
    setResult(next)
    setBusy(false)
    if (!next.ok && next.error !== 'unavailable') sourceInput.current?.focus()
  }

  function errorText() {
    if (!failure) return undefined
    if (failure.error === 'syntax') {
      return t('errors.syntax', {
        line: numbers.format(failure.position.line),
        column: numbers.format(failure.position.column),
      })
    }
    return t(`errors.${failure.error}`, { limit: numbers.format(graphqlTextLimit) })
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{hint}</p>
              <Textarea id={sourceId} ref={sourceInput} dir="ltr" value={source} required
                className="h-56 field-sizing-fixed font-mono" spellCheck={false} autoCapitalize="off" autoCorrect="off"
                aria-invalid={sourceError || undefined} aria-describedby={sourceError ? `${hintId} ${errorId}` : hintId}
                onChange={event => updateSource(event.currentTarget.value)} />
            </Field>
            <Field label={t('indent')} htmlFor={indentId}>
              <select id={indentId} value={indent} className="block max-w-full rounded-md border border-input bg-background p-2 text-sm focus-visible:outline-2 focus-visible:outline-ring"
                onChange={event => {
                  setIndent(event.currentTarget.value === '4' ? 4 : 2)
                  resetResult()
                }}>
                {[2, 4].map(size => <option key={size} value={size}>{t('spaces', { count: numbers.format(size) })}</option>)}
              </select>
            </Field>
            {failure && <div id={errorId}><ErrorMessage>{errorText()}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" aria-disabled={busy}>{shared('format')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                updateSource(graphqlExample)
                sourceInput.current?.focus()
              }}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                updateSource('')
                setIndent(2)
                sourceInput.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {t(result?.ok ? 'ready' : busy ? 'busy' : 'empty')}
          </p>
          {result?.ok && <Output value={result.value} label={t('output')} filename="formatted.graphql"
            fixedHeight textareaClassName="h-56 min-h-56" />}
        </Panel>
      </div>
    </Workbench>
  )
}
