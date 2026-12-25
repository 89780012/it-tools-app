import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { allocateProportionally, allocationLimits } from '@/lib/proportional-allocation'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'proportional-allocation-calculator'
const totalId = `${id}-total`
const weightsId = `${id}-weights`
const example = 'A = 1\nB = 1\nC = 1'

export default function ProportionalAllocationCalculator() {
  const t = useTranslations('allocation')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const totalInput = useRef<HTMLInputElement>(null)
  const weightsInput = useRef<HTMLTextAreaElement>(null)
  const [total, setTotal] = useState('')
  const [weights, setWeights] = useState('')
  const [result, setResult] = useState<ReturnType<typeof allocateProportionally>>()
  const report = result?.ok ? result : undefined
  const issue = result?.ok === false ? result.issue : undefined
  const totalError = issue?.code === 'total'
  const weightsError = issue && !totalError
  const error = issue && t(`errors.${issue.code}`, {
    line: 'line' in issue ? number.format(issue.line) : '',
    total: number.format(allocationLimits.total),
    weight: number.format(allocationLimits.weight),
    items: number.format(allocationLimits.items),
    units: number.format(allocationLimits.units),
  })

  function reset(withExample: boolean) {
    setTotal(withExample ? '100' : '')
    setWeights(withExample ? example : '')
    setResult(undefined)
    totalInput.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = allocateProportionally(total, weights)
    setResult(next)
    if (!next.ok) (next.issue.code === 'total' ? totalInput : weightsInput).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form className="space-y-4" onSubmit={calculate} noValidate>
            <Field label={t('total')} htmlFor={totalId}>
              <Input id={totalId} ref={totalInput} dir="ltr" inputMode="numeric" value={total} required
                aria-invalid={totalError || undefined}
                aria-describedby={`${totalId}-hint${totalError ? ` ${totalId}-error` : ''}`}
                onChange={event => { setTotal(event.currentTarget.value); setResult(undefined) }} />
              <p id={`${totalId}-hint`} className="text-sm text-muted-foreground">{t('totalHint')}</p>
              {totalError && <div id={`${totalId}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
            </Field>
            <Field label={t('weights')} htmlFor={weightsId}>
              <p id={`${weightsId}-hint`} className="text-sm text-muted-foreground">
                {t('weightsHint')} <code dir="ltr" className="inline-block">A = 1.5</code>
              </p>
              <Textarea id={weightsId} ref={weightsInput} dir="ltr" value={weights} required spellCheck={false}
                autoCapitalize="off" autoCorrect="off" className="h-28 field-sizing-fixed font-mono"
                aria-invalid={weightsError || undefined}
                aria-describedby={`${weightsId}-hint${weightsError ? ` ${weightsId}-error` : ''}`}
                onChange={event => { setWeights(event.currentTarget.value); setResult(undefined) }} />
              {weightsError && <div id={`${weightsId}-error`}><ErrorMessage>{error}</ErrorMessage></div>}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(true)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(false)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3 max-[360px]:rtl:[&>[data-slot=card-header]]:pr-12">
          <p role="status" className="text-sm text-muted-foreground max-[360px]:rtl:pr-8">
            {report ? t('summary', { total: number.format(report.total), count: number.format(report.items.length) }) : t('empty')}
          </p>
          {report && <>
            <table className="w-full text-start text-xs sm:text-sm">
              <caption className="mb-2 text-start text-sm font-medium">{t('shares')}</caption>
              <thead className="border-y text-muted-foreground">
                <tr>
                  <th scope="col" className="px-1 py-2 text-start font-medium">{t('item')}</th>
                  <th scope="col" className="px-1 py-2 text-start font-medium max-[360px]:hidden">{t('weight')}</th>
                  <th scope="col" className="px-1 py-2 text-start font-medium">{t('units')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {report.items.map(item => (
                  <tr key={item.name}>
                    <th scope="row" className="wrap-anywhere px-1 py-2 text-start font-medium">
                      <bdi>{item.name}</bdi>
                      <span className="mt-1 block font-normal text-muted-foreground min-[360px]:hidden">
                        <span className="me-1">{t('weight')}</span>
                        <bdi dir="ltr" className="inline-block whitespace-nowrap tabular-nums">{item.weight}</bdi>
                      </span>
                    </th>
                    <td className="whitespace-nowrap px-1 py-2 tabular-nums max-[360px]:hidden"><bdi dir="ltr">{item.weight}</bdi></td>
                    <td className="whitespace-nowrap px-1 py-2 tabular-nums"><bdi>{number.format(item.units)}</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Output value={JSON.stringify({ total: report.total, items: report.items }, null, 2)} label={t('export')}
              showPreview={false} filename="proportional-allocation.json" mimeType="application/json;charset=utf-8"
              copyError={t('copyError')} />
          </>}
        </Panel>
      </div>
    </Workbench>
  )
}
