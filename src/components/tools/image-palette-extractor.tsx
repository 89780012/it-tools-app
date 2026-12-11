import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FolderOpen, Palette } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import {
  extractPalette, paletteCss, paletteLimits, PaletteError, samplePaletteImage,
  type PaletteColor, type PaletteErrorCode,
} from '@/lib/image-palette-extractor'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'image-palette-extractor'
const defaultCount = 6
const counts = Array.from({ length: paletteLimits.maxColors - paletteLimits.minColors + 1 }, (_, index) => index + paletteLimits.minColors)

type Source = File | 'example'
type Result = { colors: PaletteColor[]; preview: string; css: string }
type Status = { kind: 'working' } | { kind: 'ready'; result: Result } | { kind: 'error'; code: PaletteErrorCode }

function exampleImage() {
  const canvas = document.createElement('canvas')
  canvas.width = 240
  canvas.height = 144
  const context = canvas.getContext('2d')
  if (!context) throw new PaletteError('render')
  context.fillStyle = '#EAD8B1'
  context.fillRect(0, 0, 240, 144)
  context.fillStyle = '#B65740'
  context.fillRect(34, 20, 65, 124)
  context.fillStyle = '#243E4B'
  context.fillRect(82, 61, 158, 83)
  context.fillStyle = '#E6A84A'
  context.fillRect(137, 26, 42, 61)
  context.fillStyle = '#678574'
  context.fillRect(158, 104, 82, 40)
  return canvas
}

export default function ImagePaletteExtractor() {
  const t = useTranslations('imagePaletteExtractor')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 3 })
  const fileInput = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const task = useRef<AbortController>(null)
  const [source, setSource] = useState<Source | null>(null)
  const [count, setCount] = useState(defaultCount)
  const [status, setStatus] = useState<Status>()
  const error = status?.kind === 'error' ? status.code : undefined
  const working = status?.kind === 'working'
  const result = status?.kind === 'ready' ? status.result : undefined
  const fileError = error && error !== 'render'
  const limits = { fileMiB: number.format(paletteLimits.fileMiB), imageSide: number.format(paletteLimits.imageSide) }

  useEffect(() => () => task.current?.abort(), [])

  function reset() {
    task.current?.abort()
    task.current = null
    setStatus(undefined)
  }

  async function extract(image: Source | null, colorCount: number) {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    setStatus({ kind: 'working' })
    try {
      if (!image) throw new PaletteError('missing')
      const canvas = image === 'example' ? exampleImage() : await samplePaletteImage(image, controller.signal)
      if (controller.signal.aborted) return
      const context = canvas.getContext('2d')
      if (!context) throw new PaletteError('render')
      const colors = extractPalette(context.getImageData(0, 0, canvas.width, canvas.height).data, colorCount)
      setStatus({ kind: 'ready', result: { colors, preview: canvas.toDataURL(), css: paletteCss(colors) } })
    } catch (failure) {
      if (controller.signal.aborted) return
      const code = failure instanceof PaletteError ? failure.code : 'render'
      setStatus({ kind: 'error', code })
      if (code !== 'render') choose.current?.focus()
    } finally {
      if (task.current === controller) task.current = null
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void extract(source, count)
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <Panel title={shared('input')}>
          <form className="space-y-4" onSubmit={submit}>
            <input type="file" hidden ref={fileInput} accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (!file) return
                setSource(file)
                reset()
              }} />
            <Button type="button" variant="outline" ref={choose}
              className="h-auto min-h-9 max-w-full whitespace-normal"
              aria-invalid={fileError || undefined}
              aria-describedby={[`${id}-limits`, source && `${id}-source`, fileError && `${id}-error`].filter(Boolean).join(' ')}
              onClick={() => fileInput.current?.click()}>
              <FolderOpen aria-hidden="true" />{t('choose')}
            </Button>
            {source && <p id={`${id}-source`} className="wrap-anywhere text-sm"><bdi>{source === 'example' ? t('exampleName') : source.name}</bdi></p>}
            <p id={`${id}-limits`} className="text-sm text-muted-foreground">{t('limits', limits)}</p>
            <Field label={t('colors')} htmlFor={`${id}-colors`}>
              <select id={`${id}-colors`} value={count}
                className="block min-h-9 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onChange={event => {
                  setCount(Number(event.currentTarget.value))
                  reset()
                }}>
                {counts.map(value => <option key={value} value={value}>{number.format(value)}</option>)}
              </select>
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={working} className="h-auto min-h-9 max-w-full whitespace-normal">
                <Palette aria-hidden="true" />{t('extract')}
              </Button>
              <Button type="button" variant="outline" onClick={() => {
                setSource('example')
                setCount(defaultCount)
                void extract('example', defaultCount)
              }}>{shared('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => {
                reset()
                setSource(null)
                setCount(defaultCount)
                choose.current?.focus()
              }}>{shared('clear')}</Button>
            </div>
            <div id={`${id}-error`}><ErrorMessage>{error && t(`errors.${error}`, limits)}</ErrorMessage></div>
          </form>
          {result && (
            <img src={result.preview} alt={t('preview')}
              className="max-h-40 max-w-full rounded-md border bg-[conic-gradient(var(--muted)_25%,var(--background)_0_50%,var(--muted)_0_75%,var(--background)_0)] bg-size-[12px_12px] object-contain" />
          )}
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {working ? t('working') : result ? t('ready', { count: number.format(result.colors.length) }) : t('empty')}
          </p>
          {result && (
            <>
              <ul aria-label={t('palette')} className="grid list-none grid-cols-2 gap-2 sm:grid-cols-3">
                {result.colors.map(({ hex, share }) => (
                  <li key={hex} className="overflow-hidden rounded-md border">
                    <div aria-hidden="true" className="h-10 border-b" style={{ backgroundColor: hex }} />
                    <div className="flex flex-wrap items-baseline justify-between gap-x-1 px-2 py-1.5">
                      <code dir="ltr" className="text-xs">{hex}</code>
                      <bdi className="text-xs text-muted-foreground">{percent.format(share)}</bdi>
                    </div>
                  </li>
                ))}
              </ul>
              <Output key={result.css} label={t('css')} value={result.css}
                filename="palette.css" mimeType="text/css;charset=utf-8" textareaClassName="h-40 min-h-0 field-sizing-fixed" />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
