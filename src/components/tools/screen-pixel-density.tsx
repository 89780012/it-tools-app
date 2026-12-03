import { useState, type FormEvent } from 'react'
import { Copy, Download } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  calculateScreenDensity,
  MAX_DIAGONAL,
  MAX_RESOLUTION,
  MIN_DIAGONAL,
  type ScreenInput,
  type ScreenMetrics,
} from '@/lib/screen-pixel-density'
import { downloadText, ErrorMessage, Field, Panel, Workbench } from './workbench'

const id = 'screen-pixel-density'
const empty: ScreenInput = { width: '', height: '', diagonal: '' }
const example: ScreenInput = { width: '2560', height: '1440', diagonal: '27' }
const fields = ['width', 'height', 'diagonal'] as const
const results = ['density', 'pitch', 'activeWidth', 'activeHeight'] as const

function DensityResult({ metrics }: { metrics: ScreenMetrics }) {
  const t = useTranslations('screenDensity')
  const shared = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale(), { maximumSignificantDigits: 6 })
  const [notice, setNotice] = useState<'copied' | 'copyError'>()
  const report = [...fields, ...results].map(key => `${t(key)}: ${format.format(metrics[key])}`).join('\n')

  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        {results.map(key => (
          <div key={key} className="min-w-0 space-y-1 rounded-md border bg-muted/40 p-3">
            <dt className="break-words text-sm text-muted-foreground">{t(key)}</dt>
            <dd className="break-words text-lg font-semibold tabular-nums" data-testid={`screen-${key}`}>
              <bdi dir="ltr">{format.format(metrics[key])}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2 max-sm:rtl:pr-10">
        <Button type="button" variant="outline" onClick={async () => {
          try {
            await navigator.clipboard.writeText(report)
            setNotice('copied')
          } catch {
            setNotice('copyError')
          }
        }}>
          <Copy />{shared('copy')}
        </Button>
        <Button type="button" variant="outline" onClick={() => downloadText(report, `${id}.txt`)}>
          <Download />{shared('download')}
        </Button>
        <span role="status" className="self-center text-sm text-muted-foreground">
          {notice === 'copied' ? shared('copied') : notice && t('copyError')}
        </span>
      </div>
    </>
  )
}

export function ScreenPixelDensity() {
  const t = useTranslations('screenDensity')
  const shared = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale(), { useGrouping: false })
  const [input, setInput] = useState<ScreenInput>(empty)
  const [invalid, setInvalid] = useState<keyof ScreenInput>()
  const [metrics, setMetrics] = useState<ScreenMetrics>()
  const error = invalid === 'diagonal'
    ? t('errors.diagonal', { min: format.format(MIN_DIAGONAL), max: format.format(MAX_DIAGONAL) })
    : invalid && t('errors.resolution', { max: format.format(MAX_RESOLUTION) })

  function updateInput(next: ScreenInput) {
    setInput(next)
    setInvalid(undefined)
    setMetrics(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = calculateScreenDensity(input)
    if (!result.ok) {
      setMetrics(undefined)
      setInvalid(result.field)
      event.currentTarget.querySelector<HTMLInputElement>(`[name="${result.field}"]`)?.focus()
      return
    }
    setInvalid(undefined)
    setMetrics(result.metrics)
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(field => {
                const isDiagonal = field === 'diagonal'
                const describedBy = [isDiagonal && `${id}-hint`, invalid === field && `${id}-error`].filter(Boolean).join(' ')
                return (
                  <div key={field} className={isDiagonal ? 'sm:col-span-2' : undefined}>
                    <Field label={t(field)} htmlFor={`${id}-${field}`}>
                      <Input
                        id={`${id}-${field}`}
                        name={field}
                        value={input[field]}
                        onChange={event => updateInput({ ...input, [field]: event.target.value })}
                        inputMode={isDiagonal ? 'decimal' : 'numeric'}
                        dir="ltr"
                        required
                        aria-invalid={invalid === field || undefined}
                        aria-describedby={describedBy || undefined}
                      />
                      {isDiagonal && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t('hint')}</p>}
                    </Field>
                  </div>
                )
              })}
            </div>
            <div id={`${id}-error`}><ErrorMessage>{error}</ErrorMessage></div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('calculate')}</Button>
              <Button type="button" variant="outline" onClick={() => updateInput(example)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => updateInput(empty)}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('output')}>
          <div role="status" className={metrics ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {metrics ? t('ready') : t('emptyResult')}
          </div>
          {metrics && <DensityResult metrics={metrics} />}
        </Panel>
      </div>
    </Workbench>
  )
}
