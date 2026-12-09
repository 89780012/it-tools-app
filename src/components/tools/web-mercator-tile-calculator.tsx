import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslations } from '@/i18n/compat'
import { calculateMercatorTile, tileInputLimit, tileLatitudeLimit, tileZoomLimit, type TileInput, type TileScheme } from '@/lib/web-mercator-tile'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'web-mercator-tile-calculator'
const errorId = `${id}-error`
const directions = ['west', 'south', 'east', 'north'] as const
const selectClass = 'block h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'
const resultClass = 'flex min-w-0 items-baseline justify-between gap-2 rounded-md border px-2 py-2 min-[360px]:block sm:px-3'
const resultValueClass = 'min-w-0 font-mono text-xs sm:text-sm'
const coordinatesExample = { zoom: '5', longitude: '139.6917', latitude: '35.6895' }
const emptyFields = { zoom: '', longitude: '', latitude: '', x: '', y: '' }

export default function WebMercatorTileCalculator() {
  const t = useTranslations('mercatorTile')
  const shared = useTranslations('workbench')
  const [mode, setMode] = useState<TileInput['mode']>('coordinates')
  const [scheme, setScheme] = useState<TileScheme>('xyz')
  const [fields, setFields] = useState(emptyFields)
  const [calculation, setCalculation] = useState<ReturnType<typeof calculateMercatorTile>>()
  const zoomInput = useRef<HTMLInputElement>(null)
  const error = calculation?.ok === false ? calculation : undefined
  const result = calculation?.ok ? calculation.tile : undefined
  const output = result ? JSON.stringify(result, null, 2) : ''

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateMercatorTile(mode === 'coordinates' ? { ...fields, mode } : { ...fields, mode, scheme })
    setCalculation(next)
    if (!next.ok) event.currentTarget.querySelector<HTMLInputElement>(`#${id}-${next.field}`)?.focus()
  }

  function loadExample() {
    if (mode === 'coordinates') {
      setFields({ ...fields, ...coordinatesExample })
      setCalculation(calculateMercatorTile({ mode, ...coordinatesExample }))
      return
    }
    const example = { zoom: '5', x: '28', y: scheme === 'xyz' ? '12' : '19' }
    setFields({ ...fields, ...example })
    setCalculation(calculateMercatorTile({ mode, scheme, ...example }))
  }

  function clear() {
    setFields(emptyFields)
    setCalculation(undefined)
    zoomInput.current?.focus()
  }

  function renderField(name: keyof typeof fields) {
    const fieldId = `${id}-${name}`
    const hintId = `${fieldId}-hint`
    const invalid = error?.field === name
    const hint = name === 'zoom' ? t('zoomHint', { max: tileZoomLimit }) : undefined
    const description = hint ? hintId : mode === 'coordinates' ? `${id}-coordinateHint` : undefined
    return (
      <Field label={t(name)} htmlFor={fieldId}>
        <Input
          id={fieldId}
          ref={name === 'zoom' ? zoomInput : undefined}
          dir="ltr"
          value={fields[name]}
          required
          spellCheck={false}
          autoComplete="off"
          inputMode={name === 'latitude' || name === 'longitude' ? 'text' : 'numeric'}
          className="font-mono"
          aria-invalid={invalid || undefined}
          aria-describedby={[description, invalid && errorId].filter(Boolean).join(' ') || undefined}
          onChange={event => {
            setFields({ ...fields, [name]: event.currentTarget.value })
            setCalculation(undefined)
          }}
        />
        {hint && <p id={hintId} className="text-xs text-muted-foreground">{hint}</p>}
      </Field>
    )
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('mode')} htmlFor={`${id}-mode`}>
              <select id={`${id}-mode`} className={selectClass} value={mode} onChange={event => {
                setMode(event.currentTarget.value as TileInput['mode'])
                setCalculation(undefined)
              }}>
                <option value="coordinates">{t('coordinatesMode')}</option>
                <option value="tile">{t('tileMode')}</option>
              </select>
            </Field>
            {mode === 'tile' && (
              <Field label={t('scheme')} htmlFor={`${id}-scheme`}>
                <select id={`${id}-scheme`} className={selectClass} value={scheme} onChange={event => {
                  setScheme(event.currentTarget.value as TileScheme)
                  setCalculation(undefined)
                }}>
                  <option value="xyz">{t('xyzScheme')}</option>
                  <option value="tms">{t('tmsScheme')}</option>
                </select>
              </Field>
            )}
            {renderField('zoom')}
            <div className="grid grid-cols-2 gap-3">
              {renderField(mode === 'coordinates' ? 'longitude' : 'x')}
              {renderField(mode === 'coordinates' ? 'latitude' : 'y')}
            </div>
            {mode === 'coordinates' && (
              <p id={`${id}-coordinateHint`} className="text-xs text-muted-foreground">{t('coordinateHint')}</p>
            )}
            {error && (
              <div id={errorId}>
                <ErrorMessage>{t('errors.' + error.error, {
                  max: error.error === 'tooLong' ? tileInputLimit : error.max ?? tileZoomLimit,
                  limit: tileLatitudeLimit,
                })}</ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">{t(result ? 'ready' : 'empty')}</p>
          {result && (
            <>
              <dl className="grid gap-2 min-[360px]:grid-cols-2">
                <div className={resultClass}>
                  <dt className="text-sm text-muted-foreground"><bdi dir="ltr">XYZ · z/x/y</bdi></dt>
                  <dd className={resultValueClass}><bdi dir="ltr">{result.zoom}/<wbr />{result.x}/<wbr />{result.xyzY}</bdi></dd>
                </div>
                <div className={resultClass}>
                  <dt className="text-sm text-muted-foreground"><bdi dir="ltr">TMS · z/x/y</bdi></dt>
                  <dd className={resultValueClass}><bdi dir="ltr">{result.zoom}/<wbr />{result.x}/<wbr />{result.tmsY}</bdi></dd>
                </div>
                {directions.map(direction => (
                  <div key={direction} className={resultClass}>
                    <dt className="text-sm text-muted-foreground">{t(direction)}</dt>
                    <dd className={resultValueClass}><bdi dir="ltr">{Number(result.bounds[direction].toFixed(9))}°</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output
                key={output}
                value={output}
                label={t('output')}
                filename="map-tile.json"
                mimeType="application/json;charset=utf-8"
                fixedHeight
                textareaClassName="h-36 min-h-36"
              />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
