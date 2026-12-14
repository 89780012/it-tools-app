import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { calculateRC, RC_UNITS, type RCInput, type RCReport, type RCResult } from '@/lib/rc-time-constant-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'rc-time-constant-calculator'
const initial: RCInput = {
  resistance: { value: '', unit: 'kΩ' }, capacitance: { value: '', unit: 'µF' },
  initial: '', final: '', elapsed: { value: '', unit: 'ms' },
}
const example: RCInput = {
  resistance: { value: '10', unit: 'kΩ' }, capacitance: { value: '100', unit: 'µF' },
  initial: '0', final: '5', elapsed: { value: '1000', unit: 'ms' },
}
const fields = ['resistance', 'capacitance', 'initial', 'final', 'elapsed'] as const
const readings = [
  ['tauSeconds', 's'], ['voltageVolts', 'V'], ['currentAmps', 'A'], ['energyJoules', 'J'],
] as const
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function RCResults({ report }: { report: RCReport }) {
  const t = useTranslations('rcTimeConstant')
  const locale = useLocale()
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 })
  const engineering = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7, notation: 'engineering' })
  function number(value: number) {
    return (value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e6) ? engineering : format).format(value)
  }
  return (
    <>
      <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {readings.map(([key, unit]) => (
          <div className="min-w-0 space-y-1 rounded-md border bg-muted/40 p-3" key={key}>
            <dt className="break-words text-sm text-muted-foreground">{t(key)}</dt>
            <dd className="wrap-anywhere text-lg font-semibold tabular-nums" data-testid={key}>
              <bdi dir="ltr">{number(report[key])} {unit}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{t('settling')} <bdi dir="ltr">{number(report.fiveTauSeconds)} s</bdi></p>
      <p className="text-sm text-muted-foreground">{t('sign')}</p>
      <div className="overflow-x-auto rounded-md border" tabIndex={0} role="region" aria-label={t('samples')}>
        <table className="w-full text-start text-sm">
          <caption className="caption-top px-3 py-2 text-start font-medium">{t('samples')}</caption>
          <thead><tr className="border-t bg-muted/40">
            <th scope="col" className="p-2 text-start">{t('timeSeconds')} (s)</th>
            <th scope="col" className="p-2 text-start">{t('voltageVolts')} (V)</th>
            <th scope="col" className="p-2 text-start">{t('currentAmps')} (A)</th>
          </tr></thead>
          <tbody>{report.samples.map(row => (
            <tr key={row.timeSeconds} className="border-t">
              {[row.timeSeconds, row.voltageVolts, row.currentAmps].map((value, index) => (
                <td key={index} className="p-2 tabular-nums"><bdi dir="ltr">{number(value)}</bdi></td>
              ))}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Output value={JSON.stringify(report, null, 2)} filename="rc-transient.json" mimeType="application/json" label={t('report')} fixedHeight />
    </>
  )
}

export function RCTimeConstantCalculator() {
  const t = useTranslations('rcTimeConstant')
  const w = useTranslations('workbench')
  const [input, setInput] = useState(initial)
  const [result, setResult] = useState<RCResult>()
  const resistanceInput = useRef<HTMLInputElement>(null)
  const invalidField = result?.ok === false ? result.field : undefined
  function update(next: RCInput) {
    setInput(next)
    setResult(undefined)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateRC(input)
    setResult(next)
    if (!next.ok) event.currentTarget.querySelector<HTMLInputElement>(`[name="${next.field}"]`)?.focus()
  }
  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('circuit')}</p>
            {fields.map(field => {
              const fieldId = `${id}-${field}`
              const scaled = field === 'resistance' || field === 'capacitance' || field === 'elapsed'
              const value = scaled ? input[field].value : input[field]
              const invalid = invalidField === field
              return (
                <Field key={field} label={t(field)} htmlFor={fieldId}>
                  <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2">
                    <Input id={fieldId} name={field} ref={field === 'resistance' ? resistanceInput : undefined}
                      inputMode="decimal" dir="ltr" autoComplete="off" maxLength={32} required value={value}
                      aria-invalid={invalid || undefined}
                      aria-describedby={`${id}-hint${invalid ? ` ${fieldId}-error` : ''}`}
                      onChange={event => update(scaled
                        ? { ...input, [field]: { ...input[field], value: event.target.value } }
                        : { ...input, [field]: event.target.value })} />
                    {scaled ? (
                      <select aria-label={t('unit', { label: t(field) })} className={selectClass} dir="ltr"
                        value={input[field].unit} onChange={event => update({
                          ...input, [field]: { ...input[field], unit: event.target.value },
                        })}>
                        {Object.keys(RC_UNITS[field]).map(unit => <option key={unit}>{unit}</option>)}
                      </select>
                    ) : <span className="text-center text-sm text-muted-foreground" dir="ltr">V</span>}
                  </div>
                  {invalid && <div id={`${fieldId}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                </Field>
              )
            })}
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint')}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(example)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => {
                update(initial)
                resistanceInput.current?.focus()
              }}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className={result?.ok ? 'sr-only' : 'text-sm text-muted-foreground'}>{t(result?.ok ? 'ready' : 'empty')}</p>
          {result?.ok && <RCResults report={result.report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
