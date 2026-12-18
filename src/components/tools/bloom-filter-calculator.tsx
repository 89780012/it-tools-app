import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  bloomFields,
  calculateBloomFilter,
  maxBloomItems,
  maxBloomTargetPercent,
  minBloomTargetPercent,
  type BloomFilterInputs,
} from '@/lib/bloom-filter-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'bloom-filter-calculator'
const emptyInputs: BloomFilterInputs = { items: '', target: '' }
const example: BloomFilterInputs = { items: '1000000', target: '1' }

export function BloomFilterCalculator() {
  const t = useTranslations('bloomFilter')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(emptyInputs)
  const [outcome, setOutcome] = useState<ReturnType<typeof calculateBloomFilter>>()
  const firstInput = useRef<HTMLInputElement>(null)
  const report = outcome?.ok ? outcome.report : undefined
  const error = outcome?.ok === false ? outcome.field : undefined
  const integer = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 6 })
  const hints = {
    items: t('hints.items', { max: integer.format(maxBloomItems) }),
    target: t('hints.target', {
      min: percent.format(minBloomTargetPercent / 100),
      max: percent.format(maxBloomTargetPercent / 100),
    }),
  }

  function reset(next: BloomFilterInputs) {
    setInputs(next)
    setOutcome(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateBloomFilter(inputs)
    setOutcome(calculation)
    if (!calculation.ok) {
      const control = event.currentTarget.elements.namedItem(calculation.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            {bloomFields.map(field => {
              const fieldId = `${id}-${field}`
              const invalid = error === field
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <Input id={fieldId} name={field} dir="ltr" autoComplete="off"
                    inputMode={field === 'items' ? 'numeric' : 'decimal'}
                    ref={field === 'items' ? firstInput : undefined} value={inputs[field]}
                    aria-required="true" aria-invalid={invalid}
                    aria-describedby={`${fieldId}-hint${invalid ? ` ${fieldId}-error` : ''}`}
                    onChange={event => {
                      setInputs(current => ({ ...current, [field]: event.target.value }))
                      setOutcome(undefined)
                    }} />
                  <p id={`${fieldId}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hints[field]}</p>
                  {invalid && <div id={`${fieldId}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{t(report ? 'ready' : 'waiting')}</p>
          {report && (
            <>
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
                {[
                  ['bytes', integer.format(report.byteCount)],
                  ['bits', integer.format(report.bitCount)],
                  ['hashes', integer.format(report.hashCount)],
                  ['estimated', percent.format(report.estimatedFalsePositivePercent / 100)],
                ].map(([key, value]) => (
                  <div key={key} className="min-w-0 rounded-md border p-3">
                    <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(key)}</dt>
                    <dd className="mt-1 wrap-anywhere text-base font-semibold tabular-nums sm:text-lg"><bdi>{value}</bdi></dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm leading-relaxed text-muted-foreground">{t('model')}</p>
              <Output label={t('report')} value={JSON.stringify(report, null, 2)}
                filename="bloom-filter-sizing.json" mimeType="application/json"
                fixedHeight textareaClassName="h-40 min-h-40" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
