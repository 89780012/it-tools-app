import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslations } from '@/i18n/compat'
import {
  convertTimecode, lastFrameIndex, timecodeDirections, timecodeRateOptions, timecodeRates,
  type TimecodeDirection, type TimecodeRate,
} from '@/lib/smpte-timecode-converter'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'smpte-timecode-converter'
const selectClass = 'h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-base shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm'

export default function SmpteTimecodeConverter() {
  const t = useTranslations('smpteTimecode')
  const shared = useTranslations('workbench')
  const [direction, setDirection] = useState<TimecodeDirection>('toIndex')
  const [rate, setRate] = useState<TimecodeRate>('29.97-df')
  const [value, setValue] = useState('')
  const [result, setResult] = useState<ReturnType<typeof convertTimecode>>()
  const input = useRef<HTMLInputElement>(null)
  const toIndex = direction === 'toIndex'
  const field = toIndex ? 'timecode' : 'index'
  const output = toIndex ? 'index' : 'timecode'
  const { nominal, skipped } = timecodeRates[rate]
  const format = skipped ? 'HH:MM:SS;FF' : 'HH:MM:SS:FF'
  const error = result?.ok === false ? result.error : undefined
  const maximum = lastFrameIndex(rate)

  function update(value: string) {
    setValue(value)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = convertTimecode(direction, rate, value)
    setResult(next)
    if (!next.ok) input.current?.focus()
  }

  function loadExample() {
    const example = toIndex
      ? (skipped ? `00:01:00;0${skipped}` : '00:01:00:00')
      : String(nominal * 60)
    setValue(example)
    setResult(convertTimecode(direction, rate, example))
    input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="@container space-y-4">
            <div className="grid gap-3 @min-[28rem]:grid-cols-2">
              <Field label={t('direction')} htmlFor={`${id}-direction`}>
                <select id={`${id}-direction`} className={selectClass} value={direction} onChange={event => {
                  setDirection(event.target.value as TimecodeDirection)
                  update('')
                }}>
                  {timecodeDirections.map(option => <option key={option} value={option}>{t(option)}</option>)}
                </select>
              </Field>
              <Field label={t('rate')} htmlFor={`${id}-rate`}>
                <select id={`${id}-rate`} className={`${selectClass} font-mono`} dir="ltr" value={rate} onChange={event => {
                  setRate(event.target.value as TimecodeRate)
                  setResult(undefined)
                }}>
                  {timecodeRateOptions.map(option => <option key={option} value={option}>{timecodeRates[option].label}</option>)}
                </select>
              </Field>
            </div>
            <Field label={t(field)} htmlFor={`${id}-value`}>
              <Input id={`${id}-value`} ref={input} dir="ltr" className="font-mono [unicode-bidi:bidi-override]" value={value}
                spellCheck={false} autoComplete="off" required inputMode={toIndex ? 'text' : 'numeric'}
                onChange={event => update(event.target.value)} aria-invalid={error ? true : undefined}
                aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`} />
              <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                {toIndex ? <><bdi dir="ltr" className="font-mono">{format}</bdi>{' · '}{t('timecodeHint', { max: nominal - 1 })}</>
                  : t('indexHint', { max: maximum })}
              </p>
              {error && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${error}`, { max: maximum })}</ErrorMessage></div>}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                update('')
                input.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className={result?.ok ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {result?.ok ? t('ready') : t('empty')}
          </p>
          {result?.ok && <Output key={result.value} value={result.value} label={t(output)} filename={`${id}.txt`}
            textareaClassName="min-h-11 resize-none text-lg tabular-nums" />}
        </Panel>
      </div>
    </Workbench>
  )
}
