import { useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { acceptExample, acceptLimits, negotiateAccept, type AcceptReport } from '@/lib/http-accept-negotiator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'http-accept-negotiator'
const buttons = 'flex flex-wrap gap-2 [&_button]:h-auto [&_button]:min-h-9 [&_button]:whitespace-normal'
const textarea = 'scroll-mt-20 resize-y field-sizing-fixed font-mono'

function NegotiationResults({ report }: { report: AcceptReport }) {
  const t = useTranslations('httpAccept')
  const numbers = new Intl.NumberFormat(useLocale())
  return (
    <>
      <Output value={JSON.stringify(report, null, 2) + '\n'} filename={id + '.json'}
        mimeType="application/json;charset=utf-8" label={t('report')} copyError={t('copyError')}
        showPreview={false} actionsClassName={buttons} />
      <ol role="list" aria-label={t('details')} className="space-y-2">
        {report.offers.map(({ line, mediaType, matchedRange, quality }) => (
          <li key={line} className="space-y-1 rounded-md border bg-muted/20 p-3 text-sm wrap-anywhere">
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-xs text-muted-foreground">{t('line', { position: numbers.format(line) })}</span>
              <bdi dir="ltr" className="font-mono font-medium">{mediaType}</bdi>
            </p>
            <p className="text-muted-foreground">
              {t(quality === null ? 'unmatched' : quality === 0 ? 'excluded' : 'acceptable')}
              {quality !== null && <> <bdi dir="ltr" className="font-mono">q={quality}</bdi></>}
            </p>
            {matchedRange !== null && (
              <p>{t('matched')} <bdi dir="ltr" className="font-mono">{matchedRange}</bdi></p>
            )}
          </li>
        ))}
      </ol>
    </>
  )
}

export default function HttpAcceptNegotiator() {
  const t = useTranslations('httpAccept')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const headerInput = useRef<HTMLTextAreaElement>(null)
  const offersInput = useRef<HTMLTextAreaElement>(null)
  const [header, setHeader] = useState('')
  const [offers, setOffers] = useState('')
  const [result, setResult] = useState<ReturnType<typeof negotiateAccept>>()
  const report = result?.ok ? result.report : undefined
  const error = result?.ok === false ? result.error : undefined
  const preferred = report?.offers.find(offer => offer.line === report.preferredLine)
  const limits = {
    characters: numbers.format(acceptLimits.characters),
    ranges: numbers.format(acceptLimits.ranges),
    offers: numbers.format(acceptLimits.offers),
  }

  function load(nextHeader: string, nextOffers: string) {
    setHeader(nextHeader)
    setOffers(nextOffers)
    setResult(undefined)
    headerInput.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = negotiateAccept(header, offers)
    setResult(next)
    if (!next.ok) (next.error.field === 'header' ? headerInput : offersInput).current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 pr-6 sm:pr-8 md:pr-4 lg:grid-cols-2">
        <Panel title={shared('input')} className="max-sm:gap-3 max-sm:py-4 max-sm:*:px-3">
          <form onSubmit={submit} noValidate>
            <fieldset disabled={import.meta.env.SSR} className="min-w-0 space-y-4">
              <Field label={t('header')} htmlFor={id + '-header'}>
                <Textarea ref={headerInput} id={id + '-header'} dir="ltr" value={header} spellCheck={false}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" className={textarea + ' h-20'}
                  aria-invalid={error?.field === 'header' || undefined}
                  aria-describedby={id + '-header-hint' + (error?.field === 'header' ? ' ' + id + '-error' : '')}
                  onChange={event => { setHeader(event.currentTarget.value); setResult(undefined) }} />
                <p id={id + '-header-hint'} className="text-sm text-muted-foreground">{t('headerHint', limits)}</p>
              </Field>
              <Field label={t('offers')} htmlFor={id + '-offers'}>
                <Textarea ref={offersInput} id={id + '-offers'} dir="ltr" value={offers} required spellCheck={false}
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" className={textarea + ' h-28'}
                  aria-invalid={error?.field === 'offers' || undefined}
                  aria-describedby={id + '-offers-hint' + (error?.field === 'offers' ? ' ' + id + '-error' : '')}
                  onChange={event => { setOffers(event.currentTarget.value); setResult(undefined) }} />
                <p id={id + '-offers-hint'} className="text-sm text-muted-foreground">{t('offersHint', limits)}</p>
              </Field>
              {error && <div id={id + '-error'}><ErrorMessage>{t('errors.' + error.code, {
                ...limits,
                position: 'position' in error ? numbers.format(error.position) : '',
              })}</ErrorMessage></div>}
              <div className={buttons}>
                <Button type="submit">{t('submit')}</Button>
                <Button type="button" variant="outline" onClick={() => load(acceptExample.header, acceptExample.offers)}>{shared('example')}</Button>
                <Button type="button" variant="ghost" onClick={() => load('', '')}>{shared('clear')}</Button>
              </div>
            </fieldset>
          </form>
        </Panel>
        <Panel title={shared('result')} className="max-sm:gap-3 max-sm:py-4 max-sm:*:px-3">
          <p role="status" className="text-sm font-medium wrap-anywhere">
            {import.meta.env.SSR ? shared('loadingTool') : preferred ? (
              <>{t('preferred')} <bdi dir="ltr" className="font-mono">{preferred.mediaType}</bdi></>
            ) : t(report ? 'noMatch' : 'waiting')}
          </p>
          {report && <NegotiationResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
