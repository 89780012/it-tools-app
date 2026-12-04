import { useRef, useState, type FormEvent } from 'react'
import { Copy, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateWeightedAverage, formatWeightedDecimal, type WeightedAverageResult } from '@/lib/weighted-average-calculator'
import { downloadText, ErrorMessage, Field, Panel, Workbench } from './workbench'

const id = 'weighted-average-calculator'
const inputId = `${id}-input`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const example = '80 2\n90 3\n100 5'

function ResultSummary({ result }: { result: Extract<WeightedAverageResult, { ok: true }> }) {
  const locale = useLocale()
  const t = useTranslations('weightedAverage')
  const shared = useTranslations('workbench')
  const [notice, setNotice] = useState<'copied' | 'copyError'>()
  const metrics = [
    { key: 'average', value: formatWeightedDecimal(result.average, locale) },
    { key: 'totalWeight', value: formatWeightedDecimal(result.totalWeight, locale) },
    { key: 'count', value: new Intl.NumberFormat(locale).format(result.count) },
  ]
  const report = [...metrics.map(metric => `${t(metric.key)}: ${metric.value}`), t('precision')].join('\n')

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(report)
      setNotice('copied')
    } catch {
      setNotice('copyError')
    }
  }

  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        {metrics.map(metric => (
          <div key={metric.key} className={`min-w-0 space-y-1 rounded-md border bg-muted/40 p-3 ${metric.key === 'average' ? 'col-span-2' : ''}`}>
            <dt className="text-sm text-muted-foreground">{t(metric.key)}</dt>
            <dd data-testid={`weighted-${metric.key}`} className="break-words text-lg font-semibold tabular-nums">
              <bdi dir="ltr">{metric.value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground max-sm:rtl:pr-10">{t('precision')}</p>
      <div className="flex flex-wrap items-center gap-2 max-sm:rtl:pr-10">
        <Button type="button" variant="outline" onClick={copyReport}><Copy />{shared('copy')}</Button>
        <Button type="button" variant="outline" onClick={() => downloadText(report, `${id}.txt`)}>
          <Download />{shared('download')}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {notice === 'copied' ? shared('copied') : notice && t('copyError')}
        </span>
      </div>
    </>
  )
}

export function WeightedAverageCalculator() {
  const t = useTranslations('weightedAverage')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [input, setInput] = useState('')
  const [result, setResult] = useState<WeightedAverageResult>()
  const [run, setRun] = useState(0)
  const failure = result?.ok === false ? result : undefined
  const success = result?.ok ? result : undefined
  const error = failure && ('line' in failure
    ? t(`errors.${failure.error}`, { line: new Intl.NumberFormat(locale).format(failure.line) })
    : t(`errors.${failure.error}`))

  function update(text: string) {
    setInput(text)
    setResult(undefined)
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateWeightedAverage(input)
    setResult(next)
    setRun(previous => previous + 1)
    if (!next.ok) textarea.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={calculate} className="space-y-4">
            <Field label={t('pairs')} htmlFor={inputId}>
              <Textarea
                id={inputId} ref={textarea} dir="ltr" spellCheck={false}
                className="h-40 field-sizing-fixed font-mono text-base [unicode-bidi:bidi-override]"
                value={input} onChange={event => update(event.target.value)}
                aria-invalid={failure ? true : undefined}
                aria-describedby={failure ? `${hintId} ${errorId}` : hintId}
              />
              <p id={hintId} className="text-xs text-muted-foreground">{t('hint')}</p>
            </Field>
            {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => update(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => update('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <p role="status" className={success ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {success ? `${t('average')}: ${formatWeightedDecimal(success.average, locale)}` : t('emptyResult')}
          </p>
          {success && <ResultSummary key={run} result={success} />}
        </Panel>
      </div>
    </Workbench>
  )
}
