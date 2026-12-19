import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  calculateCompoundInterest,
  compoundExample,
  compoundFields,
  compoundReportToJson,
  type CompoundInputs,
} from '@/lib/compound-interest-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'compound-interest-calculator'
const emptyInputs: CompoundInputs = { initial: '', contribution: '', rate: '', years: '', frequency: '' }
const pageSize = 12
const jsonPreviewLimit = 100_000

function amountFormatter(locale: string) {
  const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const fraction = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })
  return (cents: bigint) => format.formatToParts(cents / 100n)
    .map(part => part.type === 'fraction' ? fraction.format(cents % 100n) : part.value)
    .join('')
}

type Calculation = ReturnType<typeof calculateCompoundInterest>
type Report = Extract<Calculation, { ok: true }>['report']

function GrowthSchedule({ report }: { report: Report }) {
  const t = useTranslations('compoundInterest')
  const navigation = useTranslations('catalogNavigation')
  const locale = useLocale()
  const [page, setPage] = useState(1)
  const pages = Math.ceil(report.schedule.length / pageSize)
  const first = (page - 1) * pageSize
  const number = new Intl.NumberFormat(locale)
  const money = amountFormatter(locale)
  const json = useMemo(() => compoundReportToJson(report), [report])
  return (
    <Panel title={t('schedule')}>
      <div className="-mx-3 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring sm:mx-0" role="region" aria-label={t('schedule')} tabIndex={0}>
        <table className="w-full text-xs sm:text-sm" aria-label={t('schedule')}>
          <TableHeader>
            <TableRow>
              {(['period', 'contribution', 'interest', 'balance'] as const).map(column => (
                <TableHead key={column} scope="col" className="whitespace-normal px-1 text-start sm:px-2">{t(`columns.${column}`)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.schedule.slice(first, first + pageSize).map(row => (
              <TableRow key={row.period}>
                <th scope="row" className="px-1 py-2 text-start font-normal tabular-nums sm:px-2"><bdi>{number.format(row.period)}</bdi></th>
                <TableCell className="px-1 tabular-nums sm:px-2"><bdi>{money(row.contributionCents)}</bdi></TableCell>
                <TableCell className="px-1 tabular-nums sm:px-2"><bdi>{money(row.interestCents)}</bdi></TableCell>
                <TableCell className="px-1 tabular-nums sm:px-2"><bdi>{money(row.balanceCents)}</bdi></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1 sm:gap-2" role="group" aria-label={t('schedule')}>
          <Button type="button" variant="outline" size="sm" className="max-sm:px-2" disabled={page === 1} onClick={() => setPage(page - 1)}>{navigation('previous')}</Button>
          <p role="status" className="text-sm text-muted-foreground">{navigation('page', { page: number.format(page), pages: number.format(pages) })}</p>
          <Button type="button" variant="outline" size="sm" className="max-sm:px-2" disabled={page === pages} onClick={() => setPage(page + 1)}>{navigation('next')}</Button>
        </div>
      )}
      <Output label={t('report')} value={json} filename="compound-interest.json"
        mimeType="application/json" showPreview={json.length <= jsonPreviewLimit}
        fixedHeight textareaClassName="h-40 min-h-40" />
    </Panel>
  )
}

export function CompoundInterestCalculator() {
  const t = useTranslations('compoundInterest')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<Calculation>()
  const firstInput = useRef<HTMLInputElement>(null)
  const report = result?.ok ? result.report : undefined
  const errorField = result?.ok === false ? result.field : undefined
  const money = amountFormatter(locale)
  const metrics = report ? [
    ['finalBalance', money(report.finalBalanceCents)],
    ['totalContributed', money(report.totalContributedCents)],
    ['totalInterest', money(report.totalInterestCents)],
    ['periodCount', new Intl.NumberFormat(locale).format(report.periodCount)],
  ] as const : undefined

  function reset(next: CompoundInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateCompoundInterest(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      const control = event.currentTarget.elements.namedItem(calculation.field)
      if (control instanceof HTMLInputElement) {
        control.focus({ preventScroll: true })
        control.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      }
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <p className="text-sm leading-relaxed text-muted-foreground">{t('formatHint')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {compoundFields.map(field => {
                const inputId = `${id}-${field}`
                const invalid = errorField === field
                const integer = field === 'years' || field === 'frequency'
                return (
                  <Field key={field} label={t(field)} htmlFor={inputId}>
                    <Input id={inputId} name={field} ref={field === 'initial' ? firstInput : undefined}
                      className="scroll-mt-20" dir="ltr"
                      inputMode={integer ? 'numeric' : 'decimal'} autoComplete="off" value={inputs[field]}
                      aria-required="true" aria-invalid={invalid}
                      aria-describedby={`${inputId}-hint${invalid ? ` ${inputId}-error` : ''}`}
                      onChange={event => {
                        setInputs(current => ({ ...current, [field]: event.target.value }))
                        setResult(undefined)
                      }} />
                    <p id={`${inputId}-hint`} className="text-xs leading-relaxed text-muted-foreground">{t(`hints.${field}`)}</p>
                    {invalid && <div id={`${inputId}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                  </Field>
                )
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(compoundExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('waiting')}</p>
          {metrics && (
            <dl className="grid grid-cols-2 gap-3">
              {metrics.map(([key, value]) => (
                <div key={key} className="min-w-0 rounded-md border bg-muted/30 p-3">
                  <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(key)}</dt>
                  <dd className="mt-1 wrap-anywhere font-semibold tabular-nums"><bdi>{value}</bdi></dd>
                </div>
              ))}
            </dl>
          )}
          {report && <p className="text-sm leading-relaxed text-muted-foreground">{t('model')}</p>}
        </Panel>
      </div>
      {report && <GrowthSchedule report={report} />}
    </Workbench>
  )
}
