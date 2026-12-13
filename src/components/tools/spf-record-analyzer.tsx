import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { analyzeSpfRecord, SpfRecordError, SPF_EXAMPLE, type SpfAnalysis } from '@/lib/spf-record-analyzer'

export function SpfRecordAnalyzer() {
  const t = useTranslations('spfAnalyzer')
  const w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [result, setResult] = useState<SpfAnalysis>()
  const [error, setError] = useState<SpfRecordError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const reset = () => {
    setResult(undefined)
    setError(undefined)
  }

  function run(event: FormEvent) {
    event.preventDefault()
    try {
      setResult(analyzeSpfRecord(input))
      setError(undefined)
    } catch (caught) {
      if (!(caught instanceof SpfRecordError)) throw caught
      setResult(undefined)
      setError(caught)
      inputRef.current?.focus()
    }
  }

  const report = result
    ? JSON.stringify({ ...result, warnings: result.warnings.map(warning => t(`warnings.${warning}`)) }, null, 2)
    : ''

  return (
    <Workbench toolId="spf-record-analyzer">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={run} className="space-y-4">
            <Field label={t('input')} htmlFor="spf-record-input">
              <Textarea
                id="spf-record-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                autoComplete="off"
                className="min-h-32 font-mono"
                value={input}
                onChange={event => {
                  setInput(event.target.value)
                  reset()
                }}
                aria-invalid={!!error}
                aria-describedby={`spf-record-hint${error ? ' spf-record-error' : ''}`}
                onKeyDown={event => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
              />
              <p id="spf-record-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
            </Field>
            <div id="spf-record-error">
              <ErrorMessage>{error && t(`errors.${error.code}`, { term: error.term })}</ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('run')}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(SPF_EXAMPLE)
                  reset()
                  inputRef.current?.focus()
                }}
              >
                {w('example')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setInput('')
                  reset()
                  inputRef.current?.focus()
                }}
              >
                {w('clear')}
              </Button>
            </div>
          </form>
          <details className="rounded-md border p-3 text-sm">
            <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
            <div className="mt-3 space-y-3 text-muted-foreground">
              <p>{t('syntaxHelp')}</p>
              <p>{t('scopeHelp')}</p>
            </div>
          </details>
        </Panel>
        <Panel title={w('result')}>
          {result ? (
            <div className="space-y-4" aria-live="polite">
              <p role="status" data-testid="spf-lookup-summary" className="font-medium">
                {t('lookupSummary', { count: result.directDnsLookupTerms })}
              </p>
              <section aria-labelledby="spf-mechanisms-heading" className="space-y-2">
                <h2 id="spf-mechanisms-heading" className="text-sm font-semibold">{t('mechanismsTitle')}</h2>
                {result.mechanisms.length ? (
                  <ul className="space-y-2">
                    {result.mechanisms.map((item, index) => (
                      <li key={`${item.term}-${index}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-md border p-2 text-sm">
                        <code dir="ltr" className="break-all font-mono">{item.term}</code>
                        <span className="text-muted-foreground">{t(`mechanisms.${item.mechanism}`)}</span>
                        {item.dnsLookupCost > 0 && <span className="text-xs text-muted-foreground">{t('lookupCost')}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('noMechanisms')}</p>
                )}
              </section>
              {result.modifiers.length > 0 && (
                <section aria-labelledby="spf-modifiers-heading" className="space-y-2">
                  <h2 id="spf-modifiers-heading" className="text-sm font-semibold">{t('modifiersTitle')}</h2>
                  <ul className="space-y-2">
                    {result.modifiers.map((item, index) => (
                      <li key={`${item.term}-${index}`} className="flex min-w-0 flex-wrap items-center gap-x-2 rounded-md border p-2 text-sm">
                        <code dir="ltr" className="break-all font-mono">{item.term}</code>
                        <span className="text-muted-foreground">{item.dnsLookupCost ? t('lookupCost') : t('noLookupCost')}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section aria-labelledby="spf-warnings-heading" className="space-y-2">
                <h2 id="spf-warnings-heading" className="text-sm font-semibold">{t('warningsTitle')}</h2>
                {result.warnings.length ? (
                  <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                    {result.warnings.map(warning => <li key={warning}>{t(`warnings.${warning}`)}</li>)}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('noWarnings')}</p>
                )}
              </section>
              <Output value={report} filename="spf-analysis.json" label={t('report')} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t('empty')}</p>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
