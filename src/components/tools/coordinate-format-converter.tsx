import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { convertCoordinates, coordinateExample, type CoordinateFormat } from '@/lib/coordinate-format-converter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'coordinate-format-converter'
const axes = ['latitude', 'longitude'] as const
const directions = [
  { format: 'decimal', label: 'decimalToDms' },
  { format: 'dms', label: 'dmsToDecimal' },
] as const

export default function CoordinateFormatConverter() {
  const t = useTranslations('coordinateFormat')
  const shared = useTranslations('workbench')
  const [format, setFormat] = useState<CoordinateFormat>('decimal')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [result, setResult] = useState<ReturnType<typeof convertCoordinates>>()
  const latitudeInput = useRef<HTMLInputElement>(null)
  const longitudeInput = useRef<HTMLInputElement>(null)
  const examples = coordinateExample[format]
  const error = result?.ok === false ? result : undefined
  const output = format === 'decimal' ? 'dms' : 'decimal'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = convertCoordinates(format, latitude, longitude)
    setResult(next)
    if (!next.ok) (next.field === 'latitude' ? latitudeInput : longitudeInput).current?.focus()
  }

  function loadExample() {
    setLatitude(examples[0])
    setLongitude(examples[1])
    setResult(convertCoordinates(format, ...examples))
    latitudeInput.current?.focus()
  }

  function clear() {
    setLatitude('')
    setLongitude('')
    setResult(undefined)
    latitudeInput.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="@container space-y-4">
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">{t('direction')}</legend>
              <div className="grid gap-2 @min-[28rem]:grid-cols-2">
                {directions.map(option => (
                  <label key={option.format}
                    className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
                    <input type="radio" name={`${id}-direction`} value={option.format}
                      checked={format === option.format} className="size-4 shrink-0 accent-primary"
                      onChange={() => {
                        setFormat(option.format)
                        setResult(undefined)
                      }} />
                    <span className="min-w-0 wrap-break-word">{t(option.label)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="space-y-3">
              <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t(`hint.${format}`)}</p>
              {axes.map((axis, index) => {
                const fieldId = `${id}-${axis}`
                const isLatitude = axis === 'latitude'
                const inputRef = isLatitude ? latitudeInput : longitudeInput
                const fieldError = error?.field === axis ? error.error : undefined
                const errorId = `${fieldId}-error`
                return (
                  <Field key={axis} label={t(axis)} htmlFor={fieldId}>
                    <Input id={fieldId} ref={inputRef}
                      dir="ltr" className="font-mono" required spellCheck={false} autoComplete="off"
                      placeholder={examples[index]} value={isLatitude ? latitude : longitude}
                      aria-invalid={fieldError ? true : undefined}
                      aria-describedby={fieldError ? `${id}-hint ${errorId}` : `${id}-hint`}
                      onChange={event => {
                        const update = isLatitude ? setLatitude : setLongitude
                        update(event.target.value)
                        setResult(undefined)
                      }} />
                    {fieldError && (
                      <div id={errorId}>
                        <ErrorMessage>{t(`errors.${fieldError}`, { limit: isLatitude ? 90 : 180 })}</ErrorMessage>
                      </div>
                    )}
                  </Field>
                )
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className={result?.ok ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {result?.ok ? t('ready') : t('empty')}
          </p>
          {result?.ok && (
            <Output key={result.value} value={result.value} label={t(`output.${output}`)}
              filename="coordinates.txt" textareaClassName="min-h-16 resize-none tabular-nums" />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
