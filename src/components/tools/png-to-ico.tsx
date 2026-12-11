import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, FolderOpen } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { convertPngToIco, IcoError, icoLimits, icoSizes, type IcoErrorCode, type IcoSize } from '@/lib/png-to-ico'
import { downloadBlob, ErrorMessage, Panel, Workbench } from './workbench'

const id = 'png-to-ico'
const errorId = `${id}-error`
const limitsId = `${id}-limits`
const defaultSizes: readonly IcoSize[] = [16, 32, 48, 256]
const examplePng = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABACAYAAADlNHIOAAAA/0lEQVR42u3aMQ6CQBRFUTbjyijcuokVhYWVBtwBCbwnc37yN3BuMYGZaTJm79zm52ddEkF8EQrwRSjAF6EAX4QCfBEK8EUowBehAF+Eg/Hvj/e2IgTxRSjAF6EAX4QCfBEK8EUowBehAF+EAnwRDsZfXr8VIYgvQgG+CAX4IhTgi1CAL0IBvggF+ENHaMEfMkIb/lARWvGHiNCOf+kI/4J/2QgCiOAccAiLAN+HmAjw/YwTAb4LGVeS8F3Ke5YC/6wI8IMR4JdHgB+MAD8YAX4wAvxgBPjBCPCDEeAHI8APRoBfHoFgMAK5YARiwQikghEIBSOQCUYgEoxAwuyeLyueFZImdWLnAAAAAElFTkSuQmCC'

type Result = Awaited<ReturnType<typeof convertPngToIco>>
type Status = { kind: 'working' } | { kind: 'ready'; result: Result } | { kind: 'error'; code: IcoErrorCode }

function IconPreview({ png, size, label }: Result['frames'][number] & { label: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(png)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [png])

  return (
    <figure className="flex max-w-full flex-col items-center gap-1.5 rounded-md border p-1">
      {url && (
        <img src={url} alt="" width={size} height={size}
          className="h-auto max-w-full rounded-sm bg-[conic-gradient(var(--muted)_25%,var(--background)_0_50%,var(--muted)_0_75%,var(--background)_0)] bg-size-[12px_12px]" />
      )}
      <figcaption className="text-xs text-muted-foreground" dir="ltr">{label}</figcaption>
    </figure>
  )
}

export default function PngToIco() {
  const t = useTranslations('pngToIco')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const inputRef = useRef<HTMLInputElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const sizeRef = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController>(null)
  const [file, setFile] = useState<File | null>(null)
  const [sizes, setSizes] = useState(defaultSizes)
  const [status, setStatus] = useState<Status>()
  const error = status?.kind === 'error' ? status.code : undefined
  const sizeError = error === 'sizes'
  const fileError = !!error && !sizeError && error !== 'render'
  const working = status?.kind === 'working'
  const result = status?.kind === 'ready' ? status.result : undefined
  const limits = { fileMiB: number.format(icoLimits.fileMiB), sourceSide: number.format(icoLimits.sourceSide) }
  const dimensions = (width: number, height = width) => `${number.format(width)} × ${number.format(height)}`

  useEffect(() => () => task.current?.abort(), [])

  function resetResult() {
    task.current?.abort()
    task.current = null
    setStatus(undefined)
  }

  async function convert(source: File | null, selected: readonly IcoSize[]) {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    setStatus({ kind: 'working' })
    try {
      const result = await convertPngToIco(source, selected, controller.signal)
      if (!controller.signal.aborted) setStatus({ kind: 'ready', result })
    } catch (failure) {
      if (controller.signal.aborted) return
      const code = failure instanceof IcoError ? failure.code : 'render'
      setStatus({ kind: 'error', code })
      if (code === 'sizes') sizeRef.current?.focus()
      else if (code !== 'render') chooseRef.current?.focus()
    } finally {
      if (task.current === controller) task.current = null
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void convert(file, sizes)
  }

  function loadExample() {
    const bytes = Uint8Array.from(atob(examplePng), character => character.charCodeAt(0))
    const example = new File([bytes], 'example.png', { type: 'image/png' })
    setFile(example)
    setSizes(defaultSizes)
    void convert(example, defaultSizes)
  }

  function clear() {
    resetResult()
    setFile(null)
    setSizes(defaultSizes)
    chooseRef.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={submit}>
            <input ref={inputRef} type="file" hidden accept=".png,.apng,image/png,image/apng"
              onChange={event => {
                const selected = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (!selected) return
                setFile(selected)
                resetResult()
              }} />
            <Button ref={chooseRef} type="button" variant="outline"
              className="h-auto min-h-9 max-w-full whitespace-normal" aria-invalid={fileError || undefined}
              aria-describedby={fileError ? `${limitsId} ${errorId}` : limitsId}
              onClick={() => inputRef.current?.click()}>
              <FolderOpen aria-hidden="true" />{t('choose')}
            </Button>
            {file && <p className="wrap-anywhere text-sm"><bdi>{file.name}</bdi></p>}
            <p id={limitsId} className="text-sm text-muted-foreground">{t('limits', limits)}</p>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('sizes')}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {icoSizes.map((size, index) => (
                  <label key={size} className="flex min-h-10 items-center gap-2 rounded-md border px-2 text-sm has-checked:bg-muted/50">
                    <input ref={index === 0 ? sizeRef : undefined} type="checkbox" checked={sizes.includes(size)}
                      aria-invalid={sizeError || undefined} aria-describedby={sizeError ? errorId : undefined}
                      className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      onChange={event => {
                        setSizes(event.currentTarget.checked ? [...sizes, size] : sizes.filter(value => value !== size))
                        resetResult()
                      }} />
                    <span dir="ltr">{dimensions(size)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={working} className="h-auto min-h-9 whitespace-normal">{t('convert')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={clear}>{shared('clear')}</Button>
            </div>
            <div id={errorId}><ErrorMessage>{error && t(`errors.${error}`, limits)}</ErrorMessage></div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {working ? t('working') : result ? t('ready', {
              dimensions: '\u2066' + dimensions(result.source.width, result.source.height) + '\u2069',
            }) : t('empty')}
          </p>
          {result && (
            <>
              <div className="flex flex-wrap items-end gap-2" aria-label={t('previews')} role="group">
                {result.frames.map(frame => <IconPreview key={frame.size} {...frame} label={dimensions(frame.size)} />)}
              </div>
              <Button type="button" variant="outline" onClick={() => downloadBlob(result.ico, 'favicon.ico')}>
                <Download aria-hidden="true" />{t('download')}
              </Button>
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
