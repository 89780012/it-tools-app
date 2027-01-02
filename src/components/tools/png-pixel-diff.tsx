import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  comparePngFiles, createPngDiffExample, parsePngDiffTolerance, PngDiffError,
  PNG_DIFF_FILE_MIB, PNG_DIFF_MAX_SIDE, PNG_DIFF_MAX_CHUNKS, type PngDiffSource,
} from '@/lib/png-pixel-diff'
import { downloadBlob, ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'png-pixel-diff'
const sources = ['reference', 'candidate'] as const
type Result = Awaited<ReturnType<typeof comparePngFiles>>

function DiffResult({ result }: { result: Result }) {
  const t = useTranslations('pngPixelDiff')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumSignificantDigits: 5 })
  const [preview, setPreview] = useState('')
  const { report, png } = result
  const { width, height, changedPixels, totalPixels, changedRatio, bounds } = report

  useEffect(() => {
    const url = URL.createObjectURL(png)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [png])

  const pair = (first: number, second: number) => `${number.format(first)} × ${number.format(second)}`
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 wrap-anywhere text-sm" data-testid="png-diff-metrics">
        <div>
          <dt className="text-muted-foreground">{t('changed')}</dt>
          <dd className="font-semibold"><bdi dir="ltr">{number.format(changedPixels)} / {number.format(totalPixels)}</bdi></dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('percentage')}</dt>
          <dd className="font-semibold">{percent.format(changedRatio)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('size')}</dt>
          <dd><bdi dir="ltr">{pair(width, height)}</bdi></dd>
        </div>
        <div>
          <dt className="text-muted-foreground">{t('bounds')}</dt>
          <dd>{bounds ? (
            <bdi dir="ltr" className="inline-block" data-testid="png-diff-bounds">
              {`x: ${number.format(bounds.x)}, y: ${number.format(bounds.y)}`}<br />
              {pair(bounds.width, bounds.height)}
            </bdi>
          ) : t('noBounds')}</dd>
        </div>
      </dl>
      {bounds && preview && (
        <figure className="space-y-2">
          <img src={preview} alt={t('maskAlt')} width={width} height={height}
            className="mx-auto h-auto max-h-72 w-auto max-w-full rounded-md border [background-color:#f4f4f5] [background-image:conic-gradient(#d4d4d8_25%,transparent_0_50%,#d4d4d8_0_75%,transparent_0)] [background-size:16px_16px] [image-rendering:pixelated]" />
          <figcaption className="text-sm text-muted-foreground">{t('maskHint')}</figcaption>
        </figure>
      )}
      <Button type="button" variant="outline" onClick={() => downloadBlob(png, 'pixel-diff.png')}>
        <Download aria-hidden="true" />{t('downloadMask')}
      </Button>
      <Output value={JSON.stringify(report, null, 2)} filename="pixel-diff.json"
        mimeType="application/json;charset=utf-8" label={t('report')} showPreview={false} />
    </>
  )
}

export default function PngPixelDiff() {
  const t = useTranslations('pngPixelDiff')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const referenceInput = useRef<HTMLInputElement>(null)
  const candidateInput = useRef<HTMLInputElement>(null)
  const referenceButton = useRef<HTMLButtonElement>(null)
  const candidateButton = useRef<HTMLButtonElement>(null)
  const toleranceInput = useRef<HTMLInputElement>(null)
  const compareButton = useRef<HTMLButtonElement>(null)
  const active = useRef<AbortController | null>(null)
  const [files, setFiles] = useState<Partial<Record<PngDiffSource, File>>>({})
  const [tolerance, setTolerance] = useState('0')
  const [pending, setPending] = useState<'loadingExample' | 'comparing'>()
  const [result, setResult] = useState<Result>()
  const [issue, setIssue] = useState<PngDiffError>()

  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (issue?.field === 'reference') referenceButton.current?.focus()
    if (issue?.field === 'candidate') candidateButton.current?.focus()
    if (issue?.field === 'tolerance') toleranceInput.current?.focus()
  }, [issue])

  function resetResult() {
    active.current?.abort()
    active.current = null
    setPending(undefined)
    setResult(undefined)
    setIssue(undefined)
  }

  async function run(job: 'loadingExample' | 'comparing', work: (signal: AbortSignal) => Promise<void>) {
    resetResult()
    const controller = new AbortController()
    active.current = controller
    setPending(job)
    try {
      await work(controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) setIssue(error instanceof PngDiffError ? error : new PngDiffError('render'))
    } finally {
      if (!controller.signal.aborted) {
        active.current = null
        setPending(undefined)
      }
    }
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    void run('comparing', async signal => {
      if (!files.reference) throw new PngDiffError('missingReference', 'reference')
      if (!files.candidate) throw new PngDiffError('missingCandidate', 'candidate')
      const value = parsePngDiffTolerance(tolerance)
      const compared = await comparePngFiles(files.reference, files.candidate, value, signal)
      if (!signal.aborted) setResult(compared)
    })
  }

  const limits = { mib: number.format(PNG_DIFF_FILE_MIB), side: number.format(PNG_DIFF_MAX_SIDE), chunks: number.format(PNG_DIFF_MAX_CHUNKS) }
  const errorText = issue && t(`errors.${issue.code}`, limits)
  const errorId = `${id}-error`

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={compare}>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => {
                void run('loadingExample', async signal => {
                  const example = await createPngDiffExample(signal)
                  if (!signal.aborted) {
                    setFiles(example)
                    setTolerance('0')
                    compareButton.current?.focus()
                  }
                })
              }}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => {
                resetResult()
                setFiles({})
                setTolerance('0')
                referenceButton.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
            <p id={`${id}-file-hint`} className="text-sm text-muted-foreground">{t('fileHint', limits)}</p>
            {sources.map(source => {
              const picker = source === 'reference' ? referenceInput : candidateInput
              const button = source === 'reference' ? referenceButton : candidateButton
              const filenameId = `${id}-${source}-filename`
              return (
                <div key={source} className="space-y-1">
                  <input ref={picker} type="file" hidden accept="image/png,.png" onChange={event => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ''
                    if (!file) return
                    resetResult()
                    setFiles(previous => ({ ...previous, [source]: file }))
                  }} />
                  <Button ref={button} type="button" variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal text-start"
                    aria-invalid={issue?.field === source || undefined}
                    aria-describedby={`${id}-file-hint ${filenameId}${issue?.field === source ? ` ${errorId}` : ''}`}
                    onClick={() => picker.current?.click()}>{t(source)}</Button>
                  <p id={filenameId} className="wrap-anywhere text-sm text-muted-foreground" aria-live="polite">
                    {files[source] ? <bdi>{files[source].name}</bdi> : t('noFile')}
                  </p>
                </div>
              )
            })}
            <Field label={t('tolerance')} htmlFor={`${id}-tolerance`}>
              <Input ref={toleranceInput} id={`${id}-tolerance`} dir="ltr" inputMode="numeric" autoComplete="off"
                className="max-w-28" value={tolerance} aria-invalid={issue?.field === 'tolerance' || undefined}
                aria-describedby={`${id}-tolerance-hint${issue?.field === 'tolerance' ? ` ${errorId}` : ''}`}
                onChange={event => {
                  resetResult()
                  setTolerance(event.currentTarget.value)
                }} />
              <p id={`${id}-tolerance-hint`} className="text-sm text-muted-foreground">{t('toleranceHint')}</p>
            </Field>
            {errorText && <div id={errorId}><ErrorMessage>{errorText}</ErrorMessage></div>}
            <Button ref={compareButton} type="submit" aria-disabled={!!pending}>{t('compare')}</Button>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm" data-testid="png-diff-status">
            {pending ? t(pending) : result ? t(result.report.changedPixels ? 'ready' : 'identical') : t('waiting')}
          </p>
          {result && <DiffResult result={result} />}
        </Panel>
      </div>
    </Workbench>
  )
}
