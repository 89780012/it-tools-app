import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  simulateTokenBucket, tokenBucketExample, tokenBucketLimits, tokenBucketSettings, type TokenBucketInput,
} from '@/lib/token-bucket-simulator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'token-bucket-simulator'
const empty: TokenBucketInput = { capacity: '', rate: '', initial: '', requests: '' }
const pageSize = 25

export default function TokenBucketSimulator() {
  const t = useTranslations('tokenBucketSimulator')
  const w = useTranslations('workbench')
  const nav = useTranslations('catalogNavigation')
  const number = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 6 })
  const [input, setInput] = useState(empty)
  const [result, setResult] = useState<ReturnType<typeof simulateTokenBucket>>()
  const [page, setPage] = useState(1)
  const capacityRef = useRef<HTMLInputElement>(null)
  const issue = result?.ok === false ? result.issue : undefined
  const report = result?.ok ? result.report : undefined
  const pages = report ? Math.ceil(report.rows.length / pageSize) : 0

  function update(next: TokenBucketInput) {
    setInput(next)
    setResult(undefined)
    setPage(1)
  }

  function reset(next: TokenBucketInput) {
    update(next)
    capacityRef.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = simulateTokenBucket(input)
    setResult(next)
    setPage(1)
    if (!next.ok) {
      const control = event.currentTarget.elements.namedItem(next.issue.field)
      if (control instanceof HTMLElement) control.focus()
    }
  }

  const inputAttributes = (field: keyof TokenBucketInput) => ({
    id: `${id}-${field}`, name: field, required: true, dir: 'ltr' as const,
    value: input[field],
    'aria-invalid': issue?.field === field || undefined,
    'aria-describedby': `${id}-${field === 'requests' ? 'request' : 'setting'}-hint${issue?.field === field ? ` ${id}-error` : ''}`,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update({ ...input, [field]: event.currentTarget.value }),
  })

  return (
    <Workbench toolId={id}>
      <Panel title={w('input')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-3 md:grid-cols-3">
            {tokenBucketSettings.map(field => (
              <Field key={field} label={t(field)} htmlFor={`${id}-${field}`}>
                <Input {...inputAttributes(field)} ref={field === 'capacity' ? capacityRef : undefined}
                  inputMode="decimal" autoComplete="off" className="text-left font-mono" />
              </Field>
            ))}
          </div>
          <p id={`${id}-setting-hint`} className="text-sm text-muted-foreground">{t('settingHint')}</p>
          <Field label={t('requests')} htmlFor={`${id}-requests`}>
            <Textarea {...inputAttributes('requests')} spellCheck={false} autoCapitalize="off" autoComplete="off"
              className="h-52 field-sizing-fixed wrap-anywhere text-left font-mono md:h-44" />
            <p id={`${id}-request-hint`} className="text-sm text-muted-foreground">
              {t('requestHint', { rows: number.format(tokenBucketLimits.requests), chars: number.format(tokenBucketLimits.inputLength) })}
            </p>
          </Field>
          {issue && <div id={`${id}-error`}><ErrorMessage>{t(`errors.${issue.code}`, {
            tokens: number.format(tokenBucketLimits.tokens), time: number.format(tokenBucketLimits.elapsedMs),
            rows: number.format(tokenBucketLimits.requests), chars: number.format(tokenBucketLimits.inputLength),
            ...('line' in issue && { line: number.format(issue.line) }),
          })}</ErrorMessage></div>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('simulate')}</Button>
            <Button type="button" variant="outline" onClick={() => reset(tokenBucketExample)}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => reset(empty)}>{w('clear')}</Button>
          </div>
        </form>
      </Panel>
      <Panel title={w('result')} className="max-sm:*:pl-3 max-sm:*:pr-12 sm:*:pr-14">
        <p role="status" className="wrap-anywhere text-sm text-muted-foreground">
          {report ? t('summary', { allowed: number.format(report.allowed), rejected: number.format(report.rejected) }) : t('waiting')}
        </p>
        {report && (
          <>
            <Output value={JSON.stringify(report, null, 2)} label={t('report')} showPreview={false} copyError={t('copyError')}
              filename="token-bucket-report.json" mimeType="application/json;charset=utf-8" />
            <ul aria-label={t('outcomes')} className="space-y-2">
              {report.rows.slice((page - 1) * pageSize, page * pageSize).map(row => {
                const cells = {
                  line: number.format(row.line),
                  outcome: t(`statuses.${row.status}`),
                  elapsed: number.format(row.elapsedMs),
                  cost: number.format(row.costTokens),
                  remaining: number.format(row.remainingTokens),
                  wait: row.waitMs === null ? t('noFiniteWait') : number.format(row.waitMs),
                }
                return (
                  <li key={row.line} className="rounded-md border bg-muted/30 px-3 py-2">
                    <dl className="grid grid-cols-2 gap-2 break-words md:grid-cols-3 xl:grid-cols-6">
                      {Object.entries(cells).map(([cell, value]) => (
                        <div key={cell} className="min-w-0">
                          <dt className="text-xs text-muted-foreground">{t(cell)}</dt>
                          <dd className="text-sm font-medium tabular-nums"><bdi>{value}</bdi></dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                )
              })}
            </ul>
            {pages > 1 && (
              <nav aria-label={nav('pagination')} className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>{nav('previous')}</Button>
                <span role="status" className="text-sm tabular-nums text-muted-foreground">
                  {nav('page', { page: number.format(page), pages: number.format(pages) })}
                </span>
                <Button type="button" variant="outline" disabled={page === pages} onClick={() => setPage(page + 1)}>{nav('next')}</Button>
              </nav>
            )}
          </>
        )}
      </Panel>
    </Workbench>
  )
}
