import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  convertQuotedPrintable,
  MAX_QP_INPUT,
  QpError,
  type QpOptions,
} from '@/lib/quoted-printable'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const defaults: QpOptions = { operation: 'encode', representation: 'text' }
const selectClass = 'h-10 w-full rounded-md border bg-background px-3 text-sm'
export function QuotedPrintable() {
  const t = useTranslations('quotedPrintable')
  const w = useTranslations('workbench')
  const [input, setInput] = useState('')
  const [options, setOptions] = useState(defaults)
  const [result, setResult] =
    useState<ReturnType<typeof convertQuotedPrintable>>()
  const [error, setError] = useState<QpError>()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  function invalidate() {
    setResult(undefined)
    setError(undefined)
  }
  function convert(event: FormEvent) {
    event.preventDefault()
    try {
      setResult(convertQuotedPrintable(input, options))
      setError(undefined)
    } catch (caught) {
      if (!(caught instanceof QpError)) throw caught
      setResult(undefined)
      setError(caught)
      inputRef.current?.focus()
    }
  }
  return (
    <Workbench toolId="quoted-printable">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form className="space-y-4" onSubmit={convert}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('operation')} htmlFor="qp-operation">
                <select
                  id="qp-operation"
                  className={selectClass}
                  value={options.operation}
                  onChange={(e) => {
                    setOptions({
                      ...options,
                      operation: e.target.value as QpOptions['operation'],
                    })
                    invalidate()
                  }}
                >
                  <option value="encode">{t('encode')}</option>
                  <option value="decode">{t('decode')}</option>
                </select>
              </Field>
              <Field label={t('representation')} htmlFor="qp-representation">
                <select
                  id="qp-representation"
                  className={selectClass}
                  value={options.representation}
                  onChange={(e) => {
                    setOptions({
                      ...options,
                      representation: e.target
                        .value as QpOptions['representation'],
                    })
                    invalidate()
                  }}
                >
                  <option value="text">{t('text')}</option>
                  <option value="hex">{t('hex')}</option>
                </select>
              </Field>
            </div>
            <p className="text-sm text-muted-foreground">
              {t('representationHint')}
            </p>
            <Field label={t('data')} htmlFor="qp-input">
              <Textarea
                id="qp-input"
                ref={inputRef}
                dir="auto"
                spellCheck={false}
                className="min-h-64 font-mono text-sm"
                value={input}
                aria-invalid={!!error}
                aria-describedby={`qp-hint${error ? ' qp-error' : ''}`}
                onChange={(e) => {
                  setInput(e.target.value)
                  invalidate()
                }}
              />
              <p id="qp-hint" className="text-sm text-muted-foreground">
                {t('hint', { limit: MAX_QP_INPUT })}
              </p>
            </Field>
            <div id="qp-error">
              <ErrorMessage>
                {error &&
                  t(error.code, { limit: MAX_QP_INPUT, line: error.line })}
              </ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('convert')}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(
                    options.operation === 'decode'
                      ? 'Hello=20=E4=B8=96=E7=95=8C!=0A'
                      : options.representation === 'hex'
                        ? '48 65 6c 6c 6f 20 e4 b8 96 e7 95 8c 21 0a'
                        : 'Hello 世界!\nPrice = 42 €',
                  )
                  invalidate()
                }}
              >
                {w('example')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setInput('')
                  setOptions(defaults)
                  invalidate()
                  inputRef.current?.focus()
                }}
              >
                {w('clear')}
              </Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <div aria-live="polite" className="space-y-4">
            {result ? (
              <>
                <p className="text-sm" data-testid="qp-bytes">
                  {t('byteCount', { count: result.bytes })}
                </p>
                <Output
                  key={`${options.operation}-${options.representation}-${result.output}`}
                  allowEmpty
                  value={result.output}
                  label={t('output')}
                  filename={
                    options.operation === 'encode'
                      ? 'encoded.qp.txt'
                      : options.representation === 'hex'
                        ? 'decoded.hex.txt'
                        : 'decoded.txt'
                  }
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('emptyResult')}
              </p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t('rules')}</p>
          <p className="text-sm text-muted-foreground">{t('decodeRules')}</p>
        </Panel>
      </div>
    </Workbench>
  )
}
