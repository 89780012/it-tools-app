import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateLoanAmortization, loanExample, loanFields, loanScheduleToCsv, type LoanInputs } from '@/lib/loan-amortization-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'loan-amortization-calculator'
const emptyInputs: LoanInputs = { principal: '', annualRate: '', term: '' }
type Result = ReturnType<typeof calculateLoanAmortization>
type Schedule = Extract<Result, { ok: true }>['schedule']
const amountColumns = ['payment', 'principal', 'interest', 'balance'] as const
const pageSize = 12

function RepaymentSchedule({ schedule }: { schedule: Schedule }) {
  const t = useTranslations('loanAmortization')
  const navigation = useTranslations('catalogNavigation')
  const locale = useLocale()
  const [page, setPage] = useState(1)
  const pages = Math.ceil(schedule.length / pageSize)
  const first = (page - 1) * pageSize
  const count = new Intl.NumberFormat(locale)
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <Panel title={t('schedule')}>
      <div className="-mx-3 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring sm:mx-0"
        role="region" aria-label={t('schedule')} tabIndex={0}>
        <table className="w-full text-xs sm:text-sm" aria-label={t('schedule')}>
          <TableHeader>
            <TableRow>
              {(['month', ...amountColumns] as const).map(column => (
                <TableHead key={column} scope="col" className="whitespace-normal px-1 text-start sm:px-2">
                  {t(`columns.${column}`)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {schedule.slice(first, first + pageSize).map(row => (
              <TableRow key={row.month}>
                <th scope="row" className="px-1 py-2 text-start font-normal tabular-nums sm:px-2"><bdi>{count.format(row.month)}</bdi></th>
                {amountColumns.map(column => (
                  <TableCell key={column} className="px-1 tabular-nums sm:px-2"><bdi>{money.format(Number(row[column]) / 100)}</bdi></TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1 sm:gap-2" role="group" aria-label={t('schedule')}>
          <Button type="button" variant="outline" size="sm" className="max-sm:px-2" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: count.format(page), pages: count.format(pages) })}
          </p>
          <Button type="button" variant="outline" size="sm" className="max-sm:px-2" disabled={page === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
        </div>
      )}
      <Output label={t('csv')} filename="loan-amortization.csv" mimeType="text/csv;charset=utf-8"
        value={loanScheduleToCsv(schedule)} fixedHeight textareaClassName="h-32 min-h-32 whitespace-pre" />
    </Panel>
  )
}

export function LoanAmortizationCalculator() {
  const t = useTranslations('loanAmortization')
  const w = useTranslations('workbench')
  const locale = useLocale()
  const [inputs, setInputs] = useState(emptyInputs)
  const [result, setResult] = useState<Result>()
  const firstInput = useRef<HTMLInputElement>(null)
  const errorField = result?.ok === false ? result.field : undefined
  const report = result?.ok ? result : undefined

  function reset(next: LoanInputs) {
    setInputs(next)
    setResult(undefined)
    firstInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = calculateLoanAmortization(inputs)
    setResult(calculation)
    if (!calculation.ok) {
      const input = event.currentTarget.elements.namedItem(`${id}-${calculation.field}`)
      if (input instanceof HTMLInputElement) input.focus()
    }
  }

  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const metrics = report ? {
    payment: money.format(Number(report.payment) / 100),
    totalInterest: money.format(Number(report.totalInterest) / 100),
    totalPaid: money.format(Number(report.totalPaid) / 100),
    paymentCount: new Intl.NumberFormat(locale).format(report.schedule.length),
  } : undefined

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('formatHint')}</p>
            {loanFields.map(field => {
              const inputId = `${id}-${field}`
              const invalid = field === errorField
              return (
                <Field key={field} label={t(field)} htmlFor={inputId}>
                  <Input id={inputId} ref={field === 'principal' ? firstInput : undefined} dir="ltr"
                    inputMode={field === 'term' ? 'numeric' : 'decimal'} autoComplete="off" value={inputs[field]}
                    aria-required="true" aria-invalid={invalid}
                    aria-describedby={invalid ? `${id}-error ${id}-hint` : `${id}-hint`}
                    onChange={event => {
                      const value = event.target.value
                      setInputs(current => ({ ...current, [field]: value }))
                      setResult(undefined)
                    }} />
                  {invalid && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                </Field>
              )
            })}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(loanExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(emptyInputs)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">{report ? t('ready') : t('empty')}</p>
          {metrics && (
            <dl className="grid grid-cols-2 gap-3">
              {Object.entries(metrics).map(([metric, value]) => (
                <div key={metric} className="rounded-md border bg-muted/30 p-3">
                  <dt className="hyphens-auto wrap-anywhere text-sm text-muted-foreground">{t(metric)}</dt>
                  <dd className="wrap-anywhere font-semibold tabular-nums"><bdi>{value}</bdi></dd>
                </div>
              ))}
            </dl>
          )}
        </Panel>
      </div>
      {report && <RepaymentSchedule schedule={report.schedule} />}
    </Workbench>
  )
}
