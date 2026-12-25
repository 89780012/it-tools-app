import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateResistorNetwork, resistanceLimits, resistorNetworkExample, type ResistanceResult } from '@/lib/resistor-network-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'resistor-network-calculator'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`

export default function ResistorNetworkCalculator() {
  const t = useTranslations('resistorNetwork')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ResistanceResult>()
  const input = useRef<HTMLTextAreaElement>(null)
  const report = result?.ok ? result.report : undefined
  const issue = result?.ok === false ? result.issue : undefined
  const count = new Intl.NumberFormat(locale)
  const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 })

  function formatResistance(ohms: number) {
    if (ohms >= 1_000_000) return `${number.format(ohms / 1_000_000)} MΩ`
    if (ohms >= 1_000) return `${number.format(ohms / 1_000)} kΩ`
    if (ohms !== 0 && ohms < 0.001) return `${number.format(ohms * 1_000_000)} µΩ`
    return `${number.format(ohms)} Ω`
  }

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    input.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateResistorNetwork(source)
    setResult(next)
    if (!next.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
              <Textarea id={sourceId} ref={input} dir="ltr" spellCheck={false} value={source}
                aria-required="true" aria-invalid={Boolean(issue)}
                aria-describedby={issue ? `${hintId} ${errorId}` : hintId}
                className="h-28 min-h-28 field-sizing-fixed font-mono sm:h-40 sm:min-h-40"
                onChange={event => update(event.target.value)} />
            </Field>
            {issue && <div id={errorId}><ErrorMessage>{t(`errors.${issue.code}`, {
              input: count.format(resistanceLimits.input), branches: count.format(resistanceLimits.branches),
              series: count.format(resistanceLimits.series),
              line: 'line' in issue ? count.format(issue.line) : '',
              position: 'position' in issue ? count.format(issue.position) : '',
            })}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(resistorNetworkExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset('')}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <div role="status">
            {report ? (
              <dl className="rounded-md border bg-muted/40 p-3">
                <dt className="text-sm text-muted-foreground">{t('equivalent')}</dt>
                <dd className="text-xl font-semibold tabular-nums" data-testid="equivalent-resistance">
                  <bdi dir="ltr">{formatResistance(report.equivalentOhms)}</bdi>
                </dd>
              </dl>
            ) : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
          </div>
          {report && (
            <>
              <h2 className="text-sm font-medium">{t('branchTotals')}</h2>
              <dl className="divide-y rounded-md border px-3">
                {report.branches.map(({ line, totalOhms }) => (
                  <div key={line} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
                    <dt>{t('branch', { line: count.format(line) })}</dt>
                    <dd className="tabular-nums"><bdi dir="ltr">{formatResistance(totalOhms)}</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output value={JSON.stringify(report, null, 2)} filename="resistor-network.json" mimeType="application/json"
                label={t('export')} showPreview={false} />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
