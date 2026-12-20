import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { convertWkt, wktExample, wktGeometryDepthLimit, wktPositionLimit, wktTextLimit } from '@/lib/wkt-to-geojson'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'wkt-to-geojson'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`

export default function WktToGeoJSON() {
  const t = useTranslations('wktToGeoJson')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof convertWkt>>()
  const success = result?.ok ? result : undefined
  const failure = result?.ok === false ? result : undefined
  const error = failure && t(`errors.${failure.error}`, {
    limit: numbers.format(wktTextLimit),
    positions: numbers.format(wktPositionLimit),
    depth: numbers.format(wktGeometryDepthLimit),
  })

  function updateSource(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function setExampleOrClear(value: string) {
    updateSource(value)
    textarea.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = convertWkt(source)
    setResult(next)
    if (!next.ok) textarea.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea id={sourceId} ref={textarea} className="h-56 field-sizing-fixed font-mono" dir="ltr"
                value={source} required spellCheck={false} autoCapitalize="off" autoCorrect="off"
                aria-invalid={failure ? true : undefined} aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                onChange={event => updateSource(event.currentTarget.value)} />
            </Field>
            {error && (
              <div id={errorId}>
                <ErrorMessage>
                  {error} {failure && 'line' in failure && t('location', {
                    line: numbers.format(failure.line), column: numbers.format(failure.column),
                  })}
                </ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={() => setExampleOrClear(wktExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => setExampleOrClear('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {success ? <>{t('converted', { positions: numbers.format(success.positions) })} <bdi>{success.geometry.type}</bdi></> : t('empty')}
          </p>
          {success && <Output value={JSON.stringify(success.geometry, null, 2)} label={t('output')}
            filename="geometry.geojson" mimeType="application/geo+json;charset=utf-8" fixedHeight
            textareaClassName="h-56 min-h-56" />}
        </Panel>
      </div>
    </Workbench>
  )
}
