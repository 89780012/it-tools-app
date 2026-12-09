import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, Download, FolderOpen } from 'lucide-react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { buildSpriteSheet, SpriteError, spriteLimits } from '@/lib/png-sprite-sheet'
import { downloadBlob, ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'png-sprite-sheet-generator'
const errorId = id + '-error'
const limitsId = id + '-limits'
const defaults = { columns: '2', gap: '4' }
const examplePngs = [
  ['heart.png', 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAMCAYAAABr5z2BAAAAPElEQVR4nGNgoBb4Yh/3HxmTJI8uia4IrzwuSWIx5QZQ4gqiwoEozaQaQlJ0kqSZ2GglyxCSNKMbgk8NAGmRFNC1hOfkAAAAAElFTkSuQmCC'],
  ['diamond.png', 'iVBORw0KGgoAAAANSUhEUgAAAA4AAAANCAYAAACZ3F9/AAAAQElEQVR4nGNgwAH4lr78D8K45PFqIkkzuiaiNOPShFczIU1YNROrCUUzqZoo0ky5HykKVYriEZdmojSha8YlDwALFP9Xdp66gAAAAABJRU5ErkJggg=='],
  ['star.png', 'iVBORw0KGgoAAAANSUhEUgAAABIAAAANCAYAAACkTj4ZAAAAP0lEQVR4nGNgIAC+zuP+D8KE1BEEVDEIZgjFhpFsELoGUjFVDKOKy6jiTbICmezYo4lrCIkTNIQSNURnB2zqABWWACp32lAGAAAAAElFTkSuQmCC'],
]

type Selection = { file: File; key: number }[]
type Result = Awaited<ReturnType<typeof buildSpriteSheet>>
type Status =
  | { kind: 'building' }
  | { kind: 'error'; error: SpriteError }
  | { kind: 'ready'; result: Result }

function SpritePreview({ result }: { result: Result }) {
  const { png, manifest } = result
  const t = useTranslations('pngSpriteSheet')
  const [url, setUrl] = useState('')
  useEffect(() => {
    const next = URL.createObjectURL(png)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [png])

  return (
    <>
      {url && (
        <div className="overflow-hidden rounded-md border bg-[conic-gradient(var(--muted)_25%,var(--background)_0_50%,var(--muted)_0_75%,var(--background)_0)] bg-size-[16px_16px]">
          <img src={url} alt={t('preview')} width={manifest.width} height={manifest.height}
            className="h-auto max-h-60 w-full object-contain [image-rendering:pixelated]" />
        </div>
      )}
      <Button type="button" variant="outline" onClick={() => downloadBlob(png, manifest.image)}>
        <Download className="size-4" aria-hidden="true" />
        {t('downloadPng')}
      </Button>
      <Output value={JSON.stringify(manifest, null, 2)} label={t('manifest')}
        filename="sprite-sheet.json" mimeType="application/json"
        fixedHeight textareaClassName="h-40 min-h-40" />
    </>
  )
}

export default function PngSpriteSheetGenerator() {
  const t = useTranslations('pngSpriteSheet')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const inputRef = useRef<HTMLInputElement>(null)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const columnsRef = useRef<HTMLInputElement>(null)
  const gapRef = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController>(null)
  const [selection, setSelection] = useState<Selection>([])
  const [settings, setSettings] = useState(defaults)
  const [status, setStatus] = useState<Status>()
  const error = status?.kind === 'error' ? status.error : undefined
  const field = error?.code === 'columns' || error?.code === 'gap' ? error.code : undefined
  const fileError = !!error && !field && error.code !== 'render' && error.code !== 'sheetSize'
  const building = status?.kind === 'building'
  const result = status?.kind === 'ready' ? status.result : undefined
  const dimensions = result && [result.manifest.width, result.manifest.height].map(number.format).join(' × ')
  // Keep width before height when the surrounding sentence runs right to left.
  const displayDimensions = dimensions && (locale === 'ar' ? '\u2066' + dimensions + '\u2069' : dimensions)
  const limits = Object.fromEntries(Object.entries(spriteLimits).map(([name, value]) => [name, number.format(value)]))
  const errorText = error && t('errors.' + error.code, {
    ...limits, filename: error.filename ? '\u2068' + error.filename + '\u2069' : '',
  })

  useEffect(() => () => task.current?.abort(), [])

  function invalidate() {
    task.current?.abort()
    task.current = null
    setStatus(undefined)
  }

  async function generate(source: Selection, options: typeof defaults) {
    task.current?.abort()
    const controller = new AbortController()
    task.current = controller
    setStatus({ kind: 'building' })
    try {
      const result = await buildSpriteSheet(source.map(({ file }) => file), options.columns, options.gap, controller.signal)
      if (!controller.signal.aborted) setStatus({ kind: 'ready', result })
    } catch (failure) {
      if (controller.signal.aborted) return
      const error = failure instanceof SpriteError ? failure : new SpriteError('render')
      setStatus({ kind: 'error', error })
      if (error.code === 'columns' || error.code === 'sheetSize') columnsRef.current?.focus()
      else if (error.code === 'gap') gapRef.current?.focus()
      else if (error.code !== 'render') chooseRef.current?.focus()
    } finally {
      if (task.current === controller) task.current = null
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!building) void generate(selection, settings)
  }

  function move(index: number, direction: -1 | 1, button: HTMLButtonElement) {
    const target = index + direction
    if (target < 0 || target >= selection.length) return
    const next = [...selection]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    setSelection(next)
    invalidate()
    if (document.activeElement === button) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) button.focus()
      })
    }
  }

  function loadExample() {
    const example = examplePngs.map(([name, data], key) => ({
      file: new File([Uint8Array.from(atob(data), character => character.charCodeAt(0))], name, { type: 'image/png' }),
      key,
    }))
    setSelection(example)
    setSettings(defaults)
    void generate(example, defaults)
  }

  function clear() {
    setSelection([])
    setSettings(defaults)
    invalidate()
    chooseRef.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate className="space-y-4">
            <input ref={inputRef} type="file" hidden multiple accept=".png,.apng,image/png,image/apng"
              onChange={event => {
                const next = Array.from(event.currentTarget.files ?? [], (file, key) => ({ file, key }))
                event.currentTarget.value = ''
                if (!next.length) return
                setSelection(next)
                invalidate()
              }} />
            <Button ref={chooseRef} type="button" variant="outline"
              aria-invalid={fileError || undefined}
              aria-describedby={fileError ? limitsId + ' ' + errorId : limitsId}
              onClick={() => inputRef.current?.click()}>
              <FolderOpen className="size-4" aria-hidden="true" />
              {t('chooseFiles')}
            </Button>
            <p id={limitsId} className="text-sm text-muted-foreground">{t('limits', limits)}</p>
            {!!selection.length && selection.length <= spriteLimits.files && (
              <ol className="max-h-56 list-decimal space-y-1 overflow-y-auto rounded-md border bg-muted/25 py-1 ps-8 pe-2 text-sm"
                aria-label={t('order')}>
                {selection.map(({ file, key }, index) => {
                  const filename = '\u2068' + file.name + '\u2069'
                  return (
                    <li key={key} className="marker:text-muted-foreground">
                      <div className="flex items-center justify-between gap-2">
                        <bdi className="min-w-0 wrap-anywhere">{file.name}</bdi>
                        <div className="flex shrink-0">
                          <Button type="button" size="icon" variant="ghost" className="size-8 aria-disabled:opacity-40"
                            aria-label={t('moveUp', { filename })} aria-disabled={index === 0} onClick={event => move(index, -1, event.currentTarget)}>
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </Button>
                          <Button type="button" size="icon" variant="ghost" className="size-8 aria-disabled:opacity-40"
                            aria-label={t('moveDown', { filename })} aria-disabled={index === selection.length - 1} onClick={event => move(index, 1, event.currentTarget)}>
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
            <div className="grid grid-cols-2 gap-3">
              {(['columns', 'gap'] as const).map(setting => {
                const fieldId = id + '-' + setting
                const invalid = field === setting || (setting === 'columns' && error?.code === 'sheetSize')
                return (
                  <Field key={setting} label={t(setting)} htmlFor={fieldId}>
                    <Input id={fieldId} ref={setting === 'columns' ? columnsRef : gapRef}
                      type="text" inputMode="numeric" dir="ltr" value={settings[setting]}
                      aria-invalid={invalid || undefined} aria-describedby={invalid ? errorId : undefined}
                      onChange={event => {
                        setSettings({ ...settings, [setting]: event.currentTarget.value })
                        invalidate()
                      }} />
                  </Field>
                )
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" aria-disabled={building || undefined} className="aria-disabled:opacity-60">{t('build')}</Button>
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
            {errorText && <div id={errorId}><ErrorMessage>{errorText}</ErrorMessage></div>}
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {result && displayDimensions ? t('summary', {
              count: number.format(result.manifest.sprites.length),
              dimensions: displayDimensions,
            }) : t(building ? 'building' : 'empty')}
          </p>
          {result && <SpritePreview result={result} />}
        </Panel>
      </div>
    </Workbench>
  )
}
