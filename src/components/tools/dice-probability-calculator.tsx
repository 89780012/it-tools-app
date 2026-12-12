import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { calculateDiceProbability, diceDistributionCsv, diceFields, formatDicePercent, type DiceInput } from '@/lib/dice-probability-calculator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'dice-probability-calculator'
const blank: DiceInput = { count: '', sides: '', modifier: '', target: '' }
const example: DiceInput = { count: '2', sides: '6', modifier: '0', target: '7' }

function displayProbability(successes: bigint, outcomes: bigint, format: Intl.NumberFormat) {
  const rounded = Number(formatDicePercent(successes, outcomes)) / 100
  if (rounded === 0 && successes > 0n) return `<${format.format(0.00000001)}`
  if (rounded === 1 && successes < outcomes) return `>${format.format(0.99999999)}`
  return format.format(rounded)
}

export default function DiceProbabilityCalculator() {
  const locale = useLocale()
  const t = useTranslations('diceProbability')
  const shared = useTranslations('workbench')
  const [input, setInput] = useState(blank)
  const [submission, setSubmission] = useState<ReturnType<typeof calculateDiceProbability>>()
  const result = submission?.ok ? submission : undefined
  const invalid = submission?.ok === false ? submission.field : undefined
  const numbers = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 6 })

  function reset(value: DiceInput) {
    setInput(value)
    setSubmission(undefined)
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = calculateDiceProbability(input)
    setSubmission(next)
    if (!next.ok) {
      const control = event.currentTarget.elements.namedItem(next.field)
      if (control instanceof HTMLInputElement) control.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={calculate}>
            <div className="grid gap-4 sm:grid-cols-2">
              {diceFields.map(field => (
                <Field key={field} label={t(field)} htmlFor={`${id}-${field}`}>
                  <Input id={`${id}-${field}`} name={field} dir="ltr" maxLength={12} autoComplete="off"
                    inputMode={field === 'count' || field === 'sides' ? 'numeric' : undefined}
                    value={input[field]} aria-invalid={invalid === field || undefined}
                    aria-describedby={invalid === field ? `${id}-error` : undefined}
                    onChange={event => {
                      setInput({ ...input, [field]: event.target.value })
                      setSubmission(undefined)
                    }} />
                  {invalid === field && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${field}`)}</ErrorMessage></div>}
                </Field>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={event => {
                reset(blank)
                const control = event.currentTarget.form?.elements.namedItem('count')
                if (control instanceof HTMLInputElement) control.focus()
              }}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status" className="space-y-1">
            {result ? (
              <>
                <p className="text-2xl font-semibold" data-testid="dice-probability">
                  <bdi>{displayProbability(result.successes, result.outcomes, percent)}</bdi>
                </p>
                <p className="text-sm wrap-anywhere">{t('successes', { successes: numbers.format(result.successes), outcomes: numbers.format(result.outcomes) })}</p>
                <p className="text-sm text-muted-foreground">{t('summary', { minimum: numbers.format(result.minimum), maximum: numbers.format(result.maximum), mean: numbers.format(result.mean) })}</p>
              </>
            ) : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
          </div>
          {result && <Output label={t('distribution')} value={diceDistributionCsv(result)} filename="dice-probabilities.csv"
            mimeType="text/csv;charset=utf-8" fixedHeight textareaClassName="whitespace-pre [overflow-wrap:normal]" />}
        </Panel>
      </div>
    </Workbench>
  )
}
