import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateMarkupMargin,
  markupMarginExample,
  type MarkupMarginInputs,
} from '@/lib/markup-margin-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'markup-margin-calculator'
const emptyInputs: MarkupMarginInputs = { cost: '', targetPercent: '', basis: 'markup' }
const amountHintId = `${id}-hint`
const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring'

function formatAmount(value: string, locale: string) {
  const [whole, fraction] = value.split('.')
  const groupedWhole = new Intl.NumberFormat(locale).format(BigInt(whole))
  const localizedFraction = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(Number(fraction))
  const decimalSeparator = new Intl.NumberFormat(locale).formatToParts(1.1)
    .find(part => part.type === 'decimal')?.value ?? '.'
  return `${groupedWhole}${decimalSeparator}${localizedFraction}`
}

export function MarkupMarginCalculator() {
  const t = useTranslations('markupMargin')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<ReturnType<typeof calculateMarkupMargin>>()
  const costInput = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })

  function edit(next: Partial<MarkupMarginInputs>) {
    setInputs(current => ({ ...current, ...next }))
    setResult(undefined)
  }

  function reset(next: MarkupMarginInputs) {
    setInputs(next)
    setResult(undefined)
    costInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateMarkupMargin(inputs)
    setResult(calculation)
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
            <p id={amountHintId} className="text-sm text-muted-foreground">{t('amountHint')}</p>
            <div className="space-y-4">
              <Field label={t('cost')} htmlFor={`${id}-cost`}>
                <Input id={`${id}-cost`} name="cost" ref={costInput} dir="ltr" inputMode="decimal"
                  autoComplete="off" value={inputs.cost} aria-required="true"
                  aria-invalid={error?.field === 'cost'}
                  aria-describedby={error?.field === 'cost' ? `${id}-cost-error ${amountHintId}` : amountHintId}
                  onChange={event => edit({ cost: event.target.value })} />
                {error?.field === 'cost' && (
                  <div id={`${id}-cost-error`}><ErrorMessage>{t(`errors.${error.error}`)}</ErrorMessage></div>
                )}
              </Field>
              <Field label={t('basis')} htmlFor={`${id}-basis`}>
                <select id={`${id}-basis`} className={selectClass} value={inputs.basis}
                  onChange={event => {
                    const basis = event.target.value
                    if (basis === 'markup' || basis === 'margin') edit({ basis })
                  }}>
                  <option value="markup">{t('markupBasis')}</option>
                  <option value="margin">{t('marginBasis')}</option>
                </select>
              </Field>
              <Field label={t(inputs.basis === 'markup' ? 'markupRate' : 'marginRate')} htmlFor={`${id}-target-percent`}>
                <Input id={`${id}-target-percent`} name="targetPercent" dir="ltr" inputMode="decimal"
                  autoComplete="off" value={inputs.targetPercent} aria-required="true"
                  aria-invalid={error?.field === 'targetPercent'}
                  aria-describedby={error?.field === 'targetPercent'
                    ? `${id}-percent-error ${id}-percent-hint`
                    : `${id}-percent-hint`}
                  onChange={event => edit({ targetPercent: event.target.value })} />
                <p id={`${id}-percent-hint`} className="text-xs text-muted-foreground">
                  {t(inputs.basis === 'markup' ? 'markupHint' : 'marginHint')}
                </p>
                {error?.field === 'targetPercent' && (
                  <div id={`${id}-percent-error`}><ErrorMessage>{t(`errors.${error.error}`)}</ErrorMessage></div>
                )}
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(markupMarginExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('empty')}</p>
          {report && (
            <>
              <dl className="grid gap-2 min-[360px]:grid-cols-2">
                {[
                  { label: t('sellingPrice'), value: formatAmount(report.sellingPrice, locale), primary: true },
                  { label: t('grossProfit'), value: formatAmount(report.grossProfit, locale), primary: true },
                  { label: t('markupPercent'), value: percent.format(Number(report.markupPercent) / 100), primary: false },
                  { label: t('grossMarginPercent'), value: percent.format(Number(report.grossMarginPercent) / 100), primary: false },
                ].map(({ label, value, primary }) => (
                  <div key={label} className={primary ? 'min-w-0 rounded-md border bg-muted/40 p-3' : 'min-w-0 rounded-md border p-3'}>
                    <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{label}</dt>
                    <dd className="mt-1 wrap-anywhere text-lg font-semibold tabular-nums"><bdi>{value}</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output label={t('report')} value={JSON.stringify(report, null, 2)}
                filename="markup-margin.json" mimeType="application/json"
                fixedHeight textareaClassName="h-40 min-h-40" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
