import { useId, useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  flexboxDefaults, flexboxExample, flexboxLimits, flexboxOptions, generateFlexbox, type FlexboxInput,
} from '@/lib/css-flexbox-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const choices = Object.keys(flexboxOptions) as (keyof typeof flexboxOptions)[]
const numericFields = Object.keys(flexboxLimits) as (keyof typeof flexboxLimits)[]

export default function CssFlexboxGenerator() {
  const t = useTranslations('cssFlexboxGenerator')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const id = useId()
  const firstNumeric = useRef<HTMLInputElement>(null)
  const [values, setValues] = useState(flexboxDefaults)
  const [touched, setTouched] = useState<Partial<Record<keyof typeof flexboxLimits, boolean>>>({})
  const result = generateFlexbox(values)
  const output = result.css !== undefined ? result : undefined

  function update<K extends keyof FlexboxInput>(field: K, value: FlexboxInput[K]) {
    setValues(current => ({ ...current, [field]: value }))
  }

  function reset(next: FlexboxInput) {
    setValues(next)
    setTouched({})
    firstNumeric.current?.focus()
  }

  return (
    <Workbench toolId="css-flexbox-generator">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('options')}>
          <div className="grid gap-3 min-[380px]:grid-cols-2">
            {choices.map(field => (
              <Field key={field} label={t(field)} htmlFor={`${id}-${field}`}>
                <select
                  id={`${id}-${field}`}
                  value={values[field]}
                  dir="ltr"
                  className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full min-w-0 rounded-md border px-1.5 font-mono text-base outline-none focus-visible:ring-[3px] min-[380px]:text-[13px] md:px-2 md:text-sm"
                  onChange={event => update(field, event.target.value as FlexboxInput[typeof field])}
                >
                  {flexboxOptions[field].map(value => <option key={value} value={value}>{value}</option>)}
                </select>
              </Field>
            ))}
            {numericFields.map(field => {
              const { min, max } = flexboxLimits[field]
              const error = result.errors?.[field] && touched[field]
              const context = { min: number.format(min), max: number.format(max) }
              const hintId = `${id}-${field}-hint`
              const errorId = `${id}-${field}-error`
              return (
                <Field key={field} label={t(field)} htmlFor={`${id}-${field}`}>
                  <Input
                    id={`${id}-${field}`}
                    ref={field === 'gap' ? firstNumeric : undefined}
                    dir="ltr"
                    inputMode="numeric"
                    value={values[field]}
                    onChange={event => {
                      update(field, event.target.value)
                      setTouched(current => ({ ...current, [field]: true }))
                    }}
                    aria-invalid={error || undefined}
                    aria-describedby={error ? `${hintId} ${errorId}` : hintId}
                  />
                  <p id={hintId} className="text-xs text-muted-foreground">{t('range', context)}</p>
                  {error && <div id={errorId}><ErrorMessage>{t('invalid', context)}</ErrorMessage></div>}
                </Field>
              )
            })}
          </div>
          <Label className="flex min-h-8 items-center gap-2 leading-snug">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-primary"
              checked={values.grow}
              onChange={event => update('grow', event.target.checked)}
            />
            {t('grow')}
          </Label>
          <div className="flex flex-wrap gap-2 max-sm:rtl:pr-2">
            <Button type="button" variant="outline" onClick={() => reset(flexboxExample)}>{shared('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => reset({ ...flexboxDefaults, gap: '', basis: '', items: '' })}>
              {shared('clear')}
            </Button>
          </div>
        </Panel>
        <Panel title={t('preview')}>
          {output ? (
            <>
              <div
                role="region"
                aria-label={t('preview')}
                aria-describedby={`${id}-preview-hint`}
                tabIndex={0}
                className="focus-visible:border-ring h-56 overflow-auto rounded-md border border-dashed bg-muted/40 p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                style={output.container}
              >
                {Array.from({ length: output.items }, (_, index) => (
                  <div
                    key={index}
                    className="content-center rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-center text-sm font-medium text-foreground"
                    style={{
                      ...output.item,
                      [values.direction.startsWith('row') ? 'minBlockSize' : 'minInlineSize']: 32 + index % 3 * 12,
                    }}
                  >
                    {number.format(index + 1)}
                  </div>
                ))}
              </div>
              <p id={`${id}-preview-hint`} className="text-xs text-muted-foreground">{t('previewHint')}</p>
              <Output key={output.css} value={output.css} label={t('css')} filename="flexbox.css"
                mimeType="text/css;charset=utf-8" fixedHeight actionsClassName="max-sm:rtl:pr-2" />
            </>
          ) : <p role="status" className="text-sm text-muted-foreground">{t('empty')}</p>}
        </Panel>
      </div>
    </Workbench>
  )
}
