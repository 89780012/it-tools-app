import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { buildCssUnicodeRange, unicodeRangeExample } from '@/lib/css-unicode-range'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

export default function CssUnicodeRangeGenerator() {
  const t = useTranslations('cssUnicodeRangeGenerator')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const id = useId()
  const sampleRef = useRef<HTMLTextAreaElement>(null)
  const rangesRef = useRef<HTMLTextAreaElement>(null)
  const [sample, setSample] = useState('')
  const [ranges, setRanges] = useState('')
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof buildCssUnicodeRange>>()

  const error = result && 'error' in result ? result.error : undefined
  const output = result && 'declaration' in result ? result : undefined
  const errorId = `${id}-error`
  const sampleHint = `${id}-sample-hint`
  const rangesHint = `${id}-ranges-hint`

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = buildCssUnicodeRange(sample, ranges, ignoreWhitespace)
    setResult(next)
    if ('error' in next) {
      const field = next.error.field === 'sample' ? sampleRef : rangesRef
      field.current?.focus()
    }
  }

  function reset(nextSample = '', nextRanges = '') {
    setSample(nextSample)
    setRanges(nextRanges)
    setIgnoreWhitespace(false)
    setResult(undefined)
    sampleRef.current?.focus()
  }

  return (
    <Workbench toolId="css-unicode-range-generator">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={generate} className="space-y-4">
            <Field label={t('sample')} htmlFor={`${id}-sample`}>
              <p id={sampleHint} className="text-sm text-muted-foreground">{t('sampleHint')}</p>
              <Textarea
                id={`${id}-sample`}
                ref={sampleRef}
                dir="auto"
                value={sample}
                onChange={event => { setSample(event.target.value); setResult(undefined) }}
                aria-invalid={error?.field === 'sample' || undefined}
                aria-describedby={error?.field === 'sample' ? `${sampleHint} ${errorId}` : sampleHint}
                className="h-24 field-sizing-fixed"
              />
            </Field>
            <Field label={t('ranges')} htmlFor={`${id}-ranges`}>
              <p id={rangesHint} className="text-sm text-muted-foreground">{t('rangesHint')}</p>
              <Textarea
                id={`${id}-ranges`}
                ref={rangesRef}
                dir="ltr"
                spellCheck={false}
                autoCapitalize="off"
                value={ranges}
                onChange={event => { setRanges(event.target.value); setResult(undefined) }}
                aria-invalid={error?.field === 'ranges' || undefined}
                aria-describedby={error?.field === 'ranges' ? `${rangesHint} ${errorId}` : rangesHint}
                className="h-24 field-sizing-fixed font-mono"
              />
            </Field>
            <Label className="flex min-h-6 items-start gap-2 leading-snug">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-primary"
                checked={ignoreWhitespace}
                onChange={event => { setIgnoreWhitespace(event.target.checked); setResult(undefined) }}
              />
              {t('ignoreWhitespace')}
            </Label>
            {error && (
              <div id={errorId}>
                <ErrorMessage>{t(`errors.${error.code}`, {
                  item: 'item' in error ? number.format(error.item) : '',
                })}</ErrorMessage>
              </div>
            )}
            <div className="flex flex-wrap gap-2 max-sm:rtl:pr-2">
              <Button type="submit">{t('generate')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(unicodeRangeExample.sample, unicodeRangeExample.ranges)}>
                {shared('example')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => reset()}>
                {shared('clear')}
              </Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <p role="status" className="text-sm text-muted-foreground">
            {output ? t('summary', {
              count: number.format(output.codePoints),
              ranges: number.format(output.rangeCount),
            }) : t('emptyResult')}
          </p>
          {output && (
            <Output value={output.declaration} label={t('output')} filename="unicode-range.txt"
              fixedHeight actionsClassName="max-sm:rtl:pr-2" />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
