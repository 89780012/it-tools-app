import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { robotsExample, testRobotsTxt, type RobotsError, type RobotsInput, type RobotsReport } from '@/lib/robots-txt-tester'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'robots-txt-tester'
const errorId = `${id}-error`
const emptyInput: RobotsInput = { text: '', agent: '', target: '' }

function RobotsResult({ report }: { report: RobotsReport }) {
  const t = useTranslations('robotsTester')
  const locale = useLocale()
  const numbers = new Intl.NumberFormat(locale)
  const { rule } = report

  return (
    <>
      <dl className="space-y-3 text-sm" data-testid="robots-summary">
        <div className="rounded-md border bg-muted/40 p-3">
          <dt className="text-muted-foreground">{t('decision')}</dt>
          <dd className="text-lg font-semibold">{t(`decisions.${report.decision}`)}</dd>
          {report.reason !== 'matched' && <dd className="text-muted-foreground">{t(`reasons.${report.reason}`)}</dd>}
        </div>
        <div>
          <dt className="font-medium">{t('checkedPath')}</dt>
          <dd className="wrap-anywhere"><code dir="ltr">{report.path}</code></dd>
        </div>
        <div>
          <dt className="font-medium">{t('group')}</dt>
          <dd>{t(`groups.${report.group}`)}</dd>
        </div>
        {rule && (
          <div>
            <dt className="font-medium">{t('winningRule', { line: numbers.format(rule.line) })}</dt>
            <dd className="wrap-anywhere" data-testid="robots-rule">
              <code dir="ltr">{rule.directive === 'allow' ? 'Allow' : 'Disallow'}: {rule.pattern}</code>
            </dd>
            <dd className="text-muted-foreground">{t('matchCount', { count: numbers.format(report.matchedRules) })}</dd>
          </div>
        )}
      </dl>
      {report.warningCount > 0 && (
        <div className="rounded-md border bg-muted/30 p-3 text-sm" data-testid="robots-warnings">
          <p className="font-medium">{t('warningsTitle', { count: numbers.format(report.warningCount) })}</p>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            {report.warnings.map(({ line, code }) => (
              <li key={line}>{t('warningLine', { line: numbers.format(line), message: t(`warnings.${code}`) })}</li>
            ))}
          </ul>
          {report.warningCount > report.warnings.length && <p className="mt-2">{t('moreWarnings')}</p>}
        </div>
      )}
      <Output value={JSON.stringify(report, null, 2)} filename="robots-test.json" mimeType="application/json"
        label={t('report')} showPreview={false} />
    </>
  )
}

export default function RobotsTxtTester() {
  const t = useTranslations('robotsTester')
  const shared = useTranslations('workbench')
  const [input, setInput] = useState(emptyInput)
  const [error, setError] = useState<RobotsError | null>(null)
  const [report, setReport] = useState<RobotsReport | null>(null)
  const textField = useRef<HTMLTextAreaElement>(null)
  const agentField = useRef<HTMLInputElement>(null)
  const targetField = useRef<HTMLInputElement>(null)
  const invalidText = error === 'size' || error === 'encoding'

  function update(next: RobotsInput) {
    setInput(next)
    setReport(null)
    setError(null)
  }

  function reset(next: RobotsInput) {
    update(next)
    textField.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = testRobotsTxt(input)
    if (result.ok) {
      setError(null)
      setReport(result.report)
    } else {
      setReport(null)
      setError(result.error)
      const fields = { size: textField, encoding: textField, agent: agentField, target: targetField }
      fields[result.error].current?.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('text')} htmlFor={`${id}-text`}>
              <Textarea id={`${id}-text`} ref={textField} value={input.text} dir="ltr" wrap="off" spellCheck={false} autoCapitalize="off"
                className="h-40 field-sizing-fixed font-mono" aria-invalid={invalidText || undefined}
                aria-describedby={invalidText ? errorId : `${id}-text-hint`}
                onChange={event => update({ ...input, text: event.currentTarget.value })} />
              <p id={`${id}-text-hint`} className="text-xs text-muted-foreground">{t('textHint')}</p>
            </Field>
            <Field label={t('agent')} htmlFor={`${id}-agent`}>
              <Input id={`${id}-agent`} ref={agentField} value={input.agent} dir="ltr" spellCheck={false} autoCapitalize="off"
                autoComplete="off" placeholder={robotsExample.agent} required aria-invalid={error === 'agent' || undefined}
                aria-describedby={error === 'agent' ? errorId : undefined}
                onChange={event => update({ ...input, agent: event.currentTarget.value })} />
            </Field>
            <Field label={t('target')} htmlFor={`${id}-target`}>
              <Input id={`${id}-target`} ref={targetField} value={input.target} dir="ltr" spellCheck={false} autoCapitalize="off"
                autoComplete="off" placeholder={robotsExample.target} required aria-invalid={error === 'target' || undefined}
                aria-describedby={error === 'target' ? errorId : `${id}-target-hint`}
                onChange={event => update({ ...input, target: event.currentTarget.value })} />
              <p id={`${id}-target-hint`} className="text-xs text-muted-foreground">{t('targetHint')}</p>
            </Field>
            {error && <div id={errorId}><ErrorMessage>{t(`errors.${error}`)}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('test')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(robotsExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(emptyInput)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="sr-only">{report && t(`decisions.${report.decision}`)}</p>
          {report ? <RobotsResult report={report} /> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </Panel>
      </div>
    </Workbench>
  )
}
