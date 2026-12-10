import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { decodePolyline, encodePolyline, polylineInputLimit, polylinePointLimit, type PolylinePrecision } from '@/lib/encoded-polyline'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'encoded-polyline-converter'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const examples = {
  5: '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
  6: '_izlhA~rlgdF_{geC~ywl@_kwzCn`{nI',
}
const exampleLine = `{
  "type": "LineString",
  "coordinates": [
    [-120.2, 38.5],
    [-120.95, 40.7],
    [-126.453, 43.252]
  ]
}`

type Mode = 'decode' | 'encode'

export default function EncodedPolylineConverter() {
  const t = useTranslations('encodedPolyline')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [mode, setMode] = useState<Mode>('decode')
  const [precision, setPrecision] = useState<PolylinePrecision>(5)
  const [drafts, setDrafts] = useState({ decode: '', encode: '' })
  const [result, setResult] = useState<ReturnType<typeof decodePolyline> | ReturnType<typeof encodePolyline>>()
  const failure = result?.ok === false ? result : undefined
  const success = result?.ok ? result : undefined
  const decoding = mode === 'decode'
  const limit = numbers.format(polylineInputLimit)
  const points = numbers.format(polylinePointLimit)
  const error = failure && t(`errors.${failure.error}`, {
    limit,
    points,
    ...('index' in failure && { index: numbers.format(failure.index) }),
    ...('offset' in failure && { offset: numbers.format(failure.offset) }),
  })
  const output = success && (typeof success.value === 'string'
    ? success.value
    : `{
  "type": "LineString",
  "coordinates": [
${success.value.coordinates.map(([lon, lat]) => `    [${lon}, ${lat}]`).join(',\n')}
  ]
}`)

  function convert(value: string) {
    const next = decoding ? decodePolyline(value, precision) : encodePolyline(value, precision)
    setResult(next)
    if (!next.ok) textarea.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    convert(drafts[mode])
  }

  function updateDraft(value: string) {
    setDrafts(previous => ({ ...previous, [mode]: value }))
    setResult(undefined)
  }

  function loadExample() {
    const value = decoding ? examples[precision] : exampleLine
    updateDraft(value)
    convert(value)
    textarea.current?.focus()
  }

  function clear() {
    updateDraft('')
    textarea.current?.focus()
  }

  const selectClass = 'min-h-10 w-full rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="@container space-y-4">
            <div className="grid gap-3 @min-[28rem]:grid-cols-2">
              <Field label={t('mode')} htmlFor={`${id}-mode`}>
                <select id={`${id}-mode`} className={selectClass} value={mode}
                  onChange={event => {
                    setMode(event.currentTarget.value === 'encode' ? 'encode' : 'decode')
                    setResult(undefined)
                  }}>
                  <option value="decode">{t('decode')}</option>
                  <option value="encode">{t('encode')}</option>
                </select>
              </Field>
              <Field label={t('precision')} htmlFor={`${id}-precision`}>
                <select id={`${id}-precision`} className={selectClass} value={precision}
                  onChange={event => {
                    setPrecision(event.currentTarget.value === '6' ? 6 : 5)
                    setResult(undefined)
                  }}>
                  <option value="5">{t('precision5')}</option>
                  <option value="6">{t('precision6')}</option>
                </select>
              </Field>
            </div>
            <Field label={t(decoding ? 'polyline' : 'geojson')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t(decoding ? 'decodeHint' : 'encodeHint')}</p>
              <Textarea id={sourceId} ref={textarea} value={drafts[mode]} dir="ltr"
                required spellCheck={false} autoCapitalize="off" autoCorrect="off"
                className="h-40 field-sizing-fixed font-mono"
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? `${hintId} ${errorId}` : hintId}
                onChange={event => updateDraft(event.currentTarget.value)} />
              {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {success ? t('converted', { count: numbers.format(success.count) }) : t('empty')}
          </p>
          {output && <Output key={`${mode}-${precision}`} value={output} label={t(decoding ? 'geojson' : 'polyline')}
            filename={decoding ? 'line.geojson' : 'polyline.txt'}
            mimeType={decoding ? 'application/geo+json;charset=utf-8' : undefined}
            fixedHeight textareaClassName={decoding ? 'h-44 min-h-44' : 'h-24 min-h-24'} />}
        </Panel>
      </div>
    </Workbench>
  )
}
