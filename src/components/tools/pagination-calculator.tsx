import { useId, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ErrorMessage, Field, Output, Panel, Workbench } from '@/components/tools/workbench'
import { calculatePagination, type PaginationInput } from '@/lib/pagination-calculator'

const fields = ['total', 'size', 'page'] as const
const empty = { total: '', size: '', page: '' }
const example = { total: '103', size: '25', page: '5' }

export default function PaginationCalculator() {
  const t = useTranslations('paginationCalculator')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const formId = useId()
  const inputs = useRef<Partial<Record<keyof PaginationInput, HTMLInputElement | null>>>({})
  const [values, setValues] = useState<PaginationInput>(empty)
  const [result, setResult] = useState<ReturnType<typeof calculatePagination>>()
  const failure = result?.ok === false ? result : undefined
  const invalidField = failure?.error === 'outOfRange' ? 'page' : failure?.error
  const report = result?.ok ? result.report : undefined
  const number = new Intl.NumberFormat(locale)
  const hintId = `${formId}-hint`
  const errorId = `${formId}-error`

  function reset(next: PaginationInput) {
    setValues(next)
    setResult(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculatePagination(values)
    setResult(next)
    if (!next.ok) inputs.current[next.error === 'outOfRange' ? 'page' : next.error]?.focus()
  }

  return (
    <Workbench toolId="pagination-calculator">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} className="space-y-4">
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            {fields.map(field => (
              <Field key={field} htmlFor={`${formId}-${field}`} label={t(field)}>
                <Input
                  id={`${formId}-${field}`}
                  ref={element => { inputs.current[field] = element }}
                  value={values[field]}
                  onChange={event => reset({ ...values, [field]: event.target.value })}
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  aria-invalid={invalidField === field || undefined}
                  aria-describedby={invalidField === field ? `${hintId} ${errorId}` : hintId}
                />
              </Field>
            ))}
            {failure && (
              <div id={errorId}>
                <ErrorMessage>
                  {failure.error === 'outOfRange'
                    ? t('errors.outOfRange', { lastPage: number.format(failure.lastPage) })
                    : t(`errors.${failure.error}`)}
                </ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(empty)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <div role="status">
            {report ? (
              <dl className="grid gap-2 sm:grid-cols-3">
                <div className="min-w-0 rounded-md border p-3">
                  <dt className="text-sm text-muted-foreground">{t('pageCount')}</dt>
                  <dd className="break-words font-medium"><bdi>{number.format(report.pageCount)}</bdi></dd>
                </div>
                <div className="min-w-0 rounded-md border p-3">
                  <dt className="text-sm text-muted-foreground">{t('offset')}</dt>
                  <dd className="break-words font-medium"><bdi>{number.format(report.offset)}</bdi></dd>
                </div>
                <div className="min-w-0 rounded-md border p-3">
                  <dt className="text-sm text-muted-foreground">{t('range')}</dt>
                  <dd className="break-words font-medium">
                    {report.firstRecord === null || report.lastRecord === null
                      ? t('noRecords')
                      : <bdi>{number.format(report.firstRecord)}–{number.format(report.lastRecord)}</bdi>}
                  </dd>
                </div>
              </dl>
            ) : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
          </div>
          {report && (
            <Output
              value={JSON.stringify(report, null, 2)}
              filename="pagination.json"
              label={t('report')}
              actionsClassName="max-sm:rtl:pr-10"
              fixedHeight
            />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
