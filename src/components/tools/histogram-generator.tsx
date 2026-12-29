import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { histogramCsv, histogramExample, histogramLimits, makeHistogram, type HistogramReport } from '@/lib/histogram'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'histogram-generator'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const actionClass = 'flex flex-wrap gap-2 max-sm:pr-10'
const fixedFields = ['start', 'width', 'count'] as const
const defaults = { source: '', mode: 'auto' as 'auto' | 'fixed', start: '0', width: '10', count: '5' }
const rowsPerPage = 8

function HistogramResults({ report }: { report: HistogramReport }) {
  const t = useTranslations('histogram')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(0)
  const { bins, below, above } = report
  const maximum = Math.max(...bins.map(bin => bin.count))
  const pageCount = Math.ceil(bins.length / rowsPerPage)
  const visibleBins = bins.slice(page * rowsPerPage, (page + 1) * rowsPerPage)

  return (
    <>
      <figure className="space-y-2">
        <figcaption className="text-sm font-medium">{t('chart', { count: numbers.format(maximum) })}</figcaption>
        <div aria-hidden="true" dir="ltr">
          <div className="flex h-32 items-end gap-px border-b border-foreground/40 bg-muted/40">
            {bins.map(bin => (
              <div key={bin.lower} className="min-w-0 flex-1 bg-primary dark:bg-sky-400"
                style={{ height: `${maximum ? 100 * bin.count / maximum : 0}%` }} />
            ))}
          </div>
          <div className="flex justify-between gap-2 font-mono text-xs text-muted-foreground">
            <span className="wrap-anywhere">{bins[0].lower}</span>
            <span className="wrap-anywhere text-right">{bins[bins.length - 1].upper}</span>
          </div>
        </div>
      </figure>

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="min-w-0 rounded-md border p-2">
          <dt>{t('below')}</dt><dd className="font-semibold tabular-nums">{numbers.format(below)}</dd>
        </div>
        <div className="min-w-0 rounded-md border p-2">
          <dt>{t('above')}</dt><dd className="font-semibold tabular-nums">{numbers.format(above)}</dd>
        </div>
      </dl>

      <table className="w-full table-fixed text-start text-sm">
        <caption className="pb-2 text-start font-medium">{t('table')}</caption>
        <thead className="border-y bg-muted/40">
          <tr>
            <th scope="col" className="w-2/3 px-2 py-2 text-start font-medium">{t('interval')}</th>
            <th scope="col" className="wrap-anywhere px-2 py-2 text-start font-medium">{t('frequency')}</th>
          </tr>
        </thead>
        <tbody className="divide-y border-b">
          {visibleBins.map(bin => (
            <tr key={bin.lower}>
              <th scope="row" className="wrap-anywhere px-2 py-1.5 text-start font-mono text-xs font-normal sm:text-sm">
                <bdi dir="ltr">[{bin.lower}, {bin.upper}{bin.upperInclusive ? ']' : ')'}</bdi>
              </th>
              <td className="px-2 py-1.5 tabular-nums">{numbers.format(bin.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pageCount > 1 && (
        <div className={`${actionClass} items-center`}>
          <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page + 1 === pageCount} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {t('page', { page: numbers.format(page + 1), pages: numbers.format(pageCount) })}
          </p>
        </div>
      )}
      <Output value={histogramCsv(report)} filename="histogram.csv" mimeType="text/csv;charset=utf-8" label={t('export')}
        showPreview={false} copyError={t('copyError')} actionsClassName={`${actionClass} rtl:max-sm:pr-0`} />
    </>
  )
}

export default function HistogramGenerator() {
  const t = useTranslations('histogram')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const source = useRef<HTMLTextAreaElement>(null)
  const start = useRef<HTMLInputElement>(null)
  const width = useRef<HTMLInputElement>(null)
  const count = useRef<HTMLInputElement>(null)
  const fields = { source, start, width, count }
  const [form, setForm] = useState(defaults)
  const [result, setResult] = useState<ReturnType<typeof makeHistogram>>()
  const report = result?.ok ? result.report : undefined
  const failure = result?.ok === false ? result : undefined
  const limits = {
    samples: numbers.format(histogramLimits.samples), characters: numbers.format(histogramLimits.characters),
    bins: numbers.format(histogramLimits.bins), magnitude: numbers.format(histogramLimits.magnitude),
    places: numbers.format(histogramLimits.places),
  }

  function update(values: Partial<typeof defaults>) {
    setForm(previous => ({ ...previous, ...values }))
    setResult(undefined)
  }

  function reset(example: boolean) {
    setForm(example ? { ...defaults, source: histogramExample } : defaults)
    setResult(undefined)
    source.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = makeHistogram(form.source, form.mode === 'fixed' ? { ...form, mode: 'fixed' } : { mode: 'auto' })
    setResult(next)
    if (!next.ok) fields[next.field].current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:*:px-3">
          <form onSubmit={submit} noValidate autoComplete="off" className="space-y-4">
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={source} value={form.source} required dir="ltr" spellCheck={false} autoCapitalize="off"
                aria-invalid={failure?.field === 'source' || undefined}
                aria-describedby={`${hintId}${failure?.field === 'source' ? ` ${errorId}` : ''}`}
                onChange={event => update({ source: event.currentTarget.value })}
                className="h-32 scroll-mt-24 field-sizing-fixed font-mono" />
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            <fieldset className="min-w-0 space-y-1">
              <legend className="text-sm font-medium">{t('mode')}</legend>
              <div className="flex flex-wrap gap-x-4 max-sm:pr-10">
                {(['auto', 'fixed'] as const).map(mode => (
                  <label key={mode} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                    <input type="radio" name={`${id}-mode`} checked={form.mode === mode} onChange={() => update({ mode })}
                      className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
                    {t(mode)}
                  </label>
                ))}
              </div>
            </fieldset>
            {form.mode === 'fixed' && (
              <div className="grid gap-3 max-sm:pr-10 sm:grid-cols-3">
                {fixedFields.map(field => (
                  <Field key={field} htmlFor={`${id}-${field}`} label={t(field)}>
                    <Input id={`${id}-${field}`} ref={fields[field]} value={form[field]} dir="ltr" className="scroll-mt-24"
                      inputMode={field === 'count' ? 'numeric' : 'decimal'} spellCheck={false} required
                      aria-invalid={failure?.field === field || undefined}
                      aria-describedby={failure?.field === field ? errorId : undefined}
                      onChange={event => update({ [field]: event.currentTarget.value })} />
                  </Field>
                ))}
              </div>
            )}
            {failure && <div id={errorId}><ErrorMessage>{t(`errors.${failure.error}`, {
              ...limits, ...('index' in failure && { index: numbers.format(failure.index) }),
            })}</ErrorMessage></div>}
            <div className={actionClass}>
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(true)}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(false)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:*:px-3 rtl:max-sm:*:pr-12">
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('summary', { samples: numbers.format(report.samples), bins: numbers.format(report.bins.length) }) : t('waiting')}
          </p>
          {report && <HistogramResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
