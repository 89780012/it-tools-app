import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateGeoJSONBounds, geoJSONCollectionDepthLimit, geoJSONInputLimit } from '@/lib/geojson-bbox'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'geojson-bbox-calculator'
const fieldId = id + '-source'
const hintId = id + '-hint'
const errorId = id + '-error'
const modeHintId = id + '-mode-hint'
const example = [
  '{',
  '  "type": "MultiPoint",',
  '  "coordinates": [',
  '    [177.5, -18.1],',
  '    [-179.4, -16.3],',
  '    [179.8, -17.2]',
  '  ]',
  '}',
].join('\n')
const directions = ['west', 'south', 'east', 'north'] as const

export default function GeoJSONBBoxCalculator() {
  const t = useTranslations('geojsonBBox')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const limit = numbers.format(geoJSONInputLimit)
  const depth = numbers.format(geoJSONCollectionDepthLimit)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [shortest, setShortest] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof calculateGeoJSONBounds>>()
  const failure = result?.ok === false ? result : undefined
  const success = result?.ok ? result : undefined
  const output = success ? `[${success.bbox.join(', ')}]` : ''
  const crosses = success && success.bbox[0] > success.bbox[2]

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateGeoJSONBounds(source, shortest)
    setResult(next)
    if (!next.ok) textarea.current?.focus()
  }

  function loadExample() {
    setSource(example)
    setResult(calculateGeoJSONBounds(example, shortest))
    textarea.current?.focus()
  }

  function clear() {
    setSource('')
    setShortest(false)
    setResult(undefined)
    textarea.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor={fieldId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint', { limit })}</p>
              <Textarea
                id={fieldId}
                ref={textarea}
                value={source}
                dir="ltr"
                required
                spellCheck={false}
                autoCapitalize="off"
                className="h-44 field-sizing-fixed font-mono"
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? hintId + ' ' + errorId : hintId}
                onChange={event => {
                  setSource(event.currentTarget.value)
                  setResult(undefined)
                }}
              />
              {failure && (
                <div id={errorId}>
                  <ErrorMessage>
                    {t('errors.' + failure.error, { limit, depth })}
                    {failure.path && <code dir="ltr" className="mt-1 block wrap-anywhere">{failure.path}</code>}
                  </ErrorMessage>
                </div>
              )}
            </Field>
            <div>
              <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={shortest}
                  aria-describedby={modeHintId}
                  onChange={event => {
                    const enabled = event.currentTarget.checked
                    setShortest(enabled)
                    if (success) setResult(calculateGeoJSONBounds(source, enabled))
                  }}
                />
                {t('shortest')}
              </label>
              <p id={modeHintId} className="text-sm text-muted-foreground">{t('modeHint')}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status" className="space-y-1 text-sm text-muted-foreground">
            <p>{success ? t('positions', { count: numbers.format(success.positionCount) }) : t('empty')}</p>
            {crosses && <p>{t('crosses')}</p>}
          </div>
          {success && (
            <>
              <dl className="grid grid-cols-2 gap-2">
                {directions.map((direction, index) => (
                  <div key={direction} className="min-w-0 rounded-md border px-3 py-2">
                    <dt className="text-sm text-muted-foreground">{t(direction)}</dt>
                    <dd className="wrap-anywhere font-mono text-sm tabular-nums"><bdi dir="ltr">{success.bbox[index]}°</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output key={output} value={output} label={t('output')} filename="bbox.json"
                mimeType="application/json;charset=utf-8" fixedHeight textareaClassName="h-16 min-h-16" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
