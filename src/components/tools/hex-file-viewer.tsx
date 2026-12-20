import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import { HEX_BLOCK_BYTES, parseHexOffset, readHexBlock } from '@/lib/hex-file-viewer'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'hex-file-viewer'
type Block = Awaited<ReturnType<typeof readHexBlock>>
type Issue = 'empty' | 'offset' | 'bounds' | 'read'

function exampleFile() {
  const bytes = Uint8Array.from({ length: 275 }, (_, index) => index % 256)
  bytes.set([0x44, 0x45, 0x4d, 0x4f, 0x00, 0xff, 0x0a, 0x80])
  bytes.set([0x45, 0x4e, 0x44], 272)
  return new File([bytes], 'sample.bin', { type: 'application/octet-stream' })
}

export default function HexFileViewer() {
  const t = useTranslations('hexFileViewer')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const fileInput = useRef<HTMLInputElement>(null)
  const choose = useRef<HTMLButtonElement>(null)
  const offsetInput = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [file, setFile] = useState<File>()
  const [offsetText, setOffsetText] = useState('')
  const [block, setBlock] = useState<Block>()
  const [issue, setIssue] = useState<Issue>()
  const [reading, setReading] = useState(false)

  useEffect(() => () => { request.current++ }, [])

  async function view(source: File, offset: number, label = String(offset)) {
    const current = ++request.current
    setOffsetText(label)
    setIssue(undefined)
    setReading(true)
    try {
      const next = await readHexBlock(source, offset)
      if (current === request.current) setBlock(next)
    } catch {
      if (current === request.current) setIssue('read')
    } finally {
      if (current === request.current) setReading(false)
    }
  }

  function load(source?: File) {
    request.current++
    setReading(false)
    setBlock(undefined)
    setIssue(undefined)
    const nonempty = source?.size ? source : undefined
    setFile(nonempty)
    if (nonempty) {
      void view(nonempty, 0)
    } else {
      setOffsetText('')
      if (source) setIssue('empty')
    }
  }

  function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return
    const offset = parseHexOffset(offsetText)
    if (offset === null || offset >= file.size) {
      request.current++
      setReading(false)
      setIssue(offset === null ? 'offset' : 'bounds')
      offsetInput.current?.focus()
      return
    }
    void view(file, offset, offsetText.trim())
  }

  const offsetIssue = issue === 'offset' || issue === 'bounds'
  const errorId = `${id}-error`
  const offsetHintId = `${id}-offset-hint`
  const error = issue && <div id={errorId}><ErrorMessage>{t(`errors.${issue}`)}</ErrorMessage></div>

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel title={shared('input')}>
          <input ref={fileInput} type="file" hidden onChange={event => {
            const source = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (source) load(source)
          }} />
          <div className="flex flex-wrap gap-2">
            <Button ref={choose} type="button" variant="outline" size="sm"
              aria-describedby={issue && !offsetIssue ? errorId : undefined}
              onClick={() => fileInput.current?.click()}>{t('choose')}</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => load(exampleFile())}>{shared('example')}</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => {
              load()
              choose.current?.focus()
            }}>{shared('clear')}</Button>
          </div>
          <div role="status" className="space-y-1 text-sm">
            {file && <p className="wrap-anywhere font-medium"><bdi>{file.name}</bdi></p>}
            <p className="text-muted-foreground">
              {file ? t('size', { bytes: numbers.format(file.size) }) : t('fileHint', { count: numbers.format(HEX_BLOCK_BYTES) })}
            </p>
          </div>
          {!offsetIssue && error}
          <form className="space-y-3" onSubmit={jump}>
            <Field label={t('offset')} htmlFor={`${id}-offset`}>
              <Input ref={offsetInput} id={`${id}-offset`} dir="ltr" type="text" value={offsetText}
                autoComplete="off" spellCheck={false} disabled={!file}
                aria-invalid={offsetIssue || undefined}
                aria-describedby={`${offsetHintId}${offsetIssue ? ` ${errorId}` : ''}`}
                onChange={event => {
                  setOffsetText(event.currentTarget.value)
                  if (offsetIssue) setIssue(undefined)
                }} />
              <p id={offsetHintId} className="text-xs text-muted-foreground">{t('offsetHint')}</p>
            </Field>
            {offsetIssue && error}
            <Button type="submit" disabled={!file}>{t('jump')}</Button>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <div role="status" className="text-sm text-muted-foreground">
            {reading ? t('reading') : block ? t('range', {
              first: numbers.format(block.offset), last: numbers.format(block.end - 1),
            }) : t('empty')}
          </div>
          {block && file && (
            <>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" type="button" disabled={block.offset === 0}
                  onClick={() => void view(file, Math.max(0, block.offset - HEX_BLOCK_BYTES))}>{t('previous')}</Button>
                <Button variant="outline" type="button" disabled={block.end === file.size}
                  onClick={() => void view(file, block.end)}>{t('next')}</Button>
              </div>
              <div className="@container space-y-2">
                <p className="text-xs text-muted-foreground" id={`${id}-dump-hint`}>
                  {t('dumpHint')} <span className="@min-[18rem]:hidden">{t('scrollHint')}</span>
                </p>
                <pre dir="ltr" tabIndex={0} role="region" aria-label={t('dump')} aria-describedby={`${id}-dump-hint`}
                  className="-mx-4 overflow-auto rounded-md border bg-muted/50 p-2 text-[11px] leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring @min-[22rem]:mx-0 @min-[27rem]:p-3 @min-[27rem]:text-sm">{block.dump}</pre>
              </div>
              <Output key={block.offset} label={t('export')} value={block.dump}
                filename={`hex-${block.offset.toString(16)}.txt`} showPreview={false} />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
