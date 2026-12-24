import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { generatePairwiseTests, pairwiseExample, pairwiseJson, pairwiseLimits, type PairwiseReport } from '@/lib/pairwise-test-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'pairwise-test-generator'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const matrixId = `${id}-matrix`
const pageSize = 10

function TestMatrix({ report }: { report: PairwiseReport }) {
  const t = useTranslations('pairwiseTestGenerator')
  const navigation = useTranslations('catalogNavigation')
  const numbers = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(0)
  const json = useMemo(() => pairwiseJson(report), [report])
  const pages = Math.ceil(report.cases.length / pageSize)
  const start = page * pageSize
  const rows = report.cases.slice(start, start + pageSize)

  return (
    <>
      <Output value={json} filename="pairwise-tests.json" mimeType="application/json"
        label={t('export')} copyError={t('copyError')} showPreview={false} />
      <div role="region" aria-labelledby={matrixId} tabIndex={0}
        className="-mx-2 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring sm:mx-0">
        <table className="w-full text-sm">
          <caption id={matrixId} className="px-3 py-2 text-start font-medium">{t('matrix')}</caption>
          <thead className="border-y bg-muted/40">
            <tr>
              <th scope="col" className="whitespace-nowrap px-1.5 py-2 text-start font-medium sm:px-3">{t('case')}</th>
              {report.parameters.map(name => (
                <th key={name} scope="col" className="px-1.5 py-2 text-start font-medium sm:px-3">
                  <bdi className="inline-block min-w-12 max-w-48 wrap-break-word whitespace-pre-wrap sm:min-w-16">{name}</bdi>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, index) => (
              <tr key={start + index}>
                <th scope="row" className="px-1.5 py-2 text-start font-medium tabular-nums sm:px-3">{numbers.format(start + index + 1)}</th>
                {row.map((value, column) => (
                  <td key={report.parameters[column]} className="px-1.5 py-2 sm:px-3">
                    <bdi className="inline-block min-w-12 max-w-48 wrap-break-word whitespace-pre-wrap sm:min-w-16">{value}</bdi>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {t('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
          </p>
        </div>
      )}
    </>
  )
}

export default function PairwiseTestGenerator() {
  const t = useTranslations('pairwiseTestGenerator')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceField = useRef<HTMLTextAreaElement>(null)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<ReturnType<typeof generatePairwiseTests>>()
  const report = result?.ok ? result.report : undefined
  const issue = result?.ok === false ? result.issue : undefined
  const error = issue && t(`errors.${issue.code}`, {
    min: numbers.format(pairwiseLimits.min), max: numbers.format(pairwiseLimits.max),
    label: numbers.format(pairwiseLimits.label), input: numbers.format(pairwiseLimits.input),
    ...('line' in issue && { line: numbers.format(issue.line) }),
  })

  function update(value: string) {
    setSource(value)
    setResult(undefined)
  }

  function reset(value: string) {
    update(value)
    sourceField.current?.focus()
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (result?.ok) return
    const next = generatePairwiseTests(source)
    setResult(next)
    if (!next.ok) sourceField.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <form onSubmit={generate} noValidate className="space-y-4">
          <Field label={t('source')} htmlFor={sourceId}>
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            <Textarea id={sourceId} ref={sourceField} dir="ltr" required spellCheck={false}
              autoCapitalize="off" autoCorrect="off" className="h-40 field-sizing-fixed font-mono"
              aria-invalid={issue ? true : undefined} aria-describedby={issue ? `${hintId} ${errorId}` : hintId}
              value={source} onChange={event => update(event.currentTarget.value)} />
            {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('generate')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(pairwiseExample)}>{shared('example')}</Button>
            <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={shared('result')}>
        <p role="status" className="text-sm text-muted-foreground">
          {report ? t('summary', {
            cases: numbers.format(report.cases.length), pairs: numbers.format(report.pairCount), full: numbers.format(report.fullCount),
          }) : t('empty')}
        </p>
        {report && <TestMatrix report={report} />}
      </Panel>
    </Workbench>
  )
}
