import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale, useTranslations } from '@/i18n/compat'
import { inspectPng, PNG_EXAMPLE, PNG_MAX_BYTES, PNG_MAX_CHUNKS, PngError } from '@/lib/png-chunk-inspector'
import { ErrorMessage, Output, Panel, Workbench } from './workbench'

const id = 'png-chunk-inspector'
const pageSize = 20
const maxMiB = PNG_MAX_BYTES / (1024 * 1024)
type Report = ReturnType<typeof inspectPng>
type Inspection =
  | { kind: 'reading' }
  | { kind: 'error'; error: PngError | 'read' }
  | { kind: 'result'; report: Report; filename?: string }

function PngReport({ report, filename }: { report: Report; filename?: string }) {
  const t = useTranslations('pngChunkInspector')
  const navigation = useTranslations('catalogNavigation')
  const number = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(1)
  const { header, chunks, crcMismatches, trailingBytes } = report
  const pages = Math.ceil(chunks.length / pageSize)
  const start = (page - 1) * pageSize
  const facts = [
    [t('dimensions'), <bdi>{number.format(header.width)} × {number.format(header.height)}</bdi>],
    [t('color'), t(`colors.${header.colorType}`)],
    [t('depth'), number.format(header.bitDepth)],
    [t('interlace'), header.interlace === 'Adam7' ? 'Adam7' : t('none')],
  ] as const

  return (
    <>
      <p className="text-sm break-all"><bdi>{filename ?? t('exampleFile')}</bdi></p>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-md border bg-muted/40 p-3 break-words">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div role="status" className="space-y-1 text-sm text-muted-foreground">
        <p>{t('summary', { chunks: number.format(chunks.length), bytes: number.format(report.byteLength) })}</p>
        <p className={crcMismatches ? 'font-medium text-destructive' : undefined}>
          {crcMismatches ? t('mismatches', { count: number.format(crcMismatches) }) : t('allMatch')}
        </p>
        {trailingBytes > 0 && <p className="font-medium text-destructive">
          {t('trailing', { count: number.format(trailingBytes) })}
        </p>}
      </div>
      <p className="text-xs text-muted-foreground md:hidden">{t('scrollTable')}</p>
      <div
        role="region"
        aria-label={t('chunkTable')}
        tabIndex={0}
        className="overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring"
      >
        <table className="w-full text-start text-sm">
          <thead className="bg-muted/50">
            <tr>
              {['chunkType', 'offset', 'length', 'stored', 'computed', 'check'].map(key =>
                <th scope="col" key={key} className="p-2.5 text-start font-medium whitespace-nowrap">{t(key)}</th>,
              )}
            </tr>
          </thead>
          <tbody>
            {chunks.slice(start, start + pageSize).map(chunk => (
              <tr key={chunk.offset} className="border-t">
                <th scope="row" className="p-2.5 text-start font-mono"><bdi>{chunk.type}</bdi></th>
                <td className="p-2.5 font-mono"><bdi>{number.format(chunk.offset)}</bdi></td>
                <td className="p-2.5 font-mono"><bdi>{number.format(chunk.length)}</bdi></td>
                <td className="p-2.5 font-mono"><bdi>{chunk.storedCrc}</bdi></td>
                <td className="p-2.5 font-mono"><bdi>{chunk.computedCrc}</bdi></td>
                <td className={chunk.crcMatches ? 'p-2.5' : 'p-2.5 font-medium text-destructive'}>
                  {t(chunk.crcMatches ? 'match' : 'mismatch')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && <nav aria-label={t('chunkTable')} className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
          {navigation('previous')}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {navigation('page', { page: number.format(page), pages: number.format(pages) })}
        </span>
        <Button type="button" variant="outline" disabled={page === pages} onClick={() => setPage(page + 1)}>
          {navigation('next')}
        </Button>
      </nav>}
      <Output
        label={t('report')}
        value={JSON.stringify(report, null, 2)}
        filename="png-chunks.json"
        mimeType="application/json"
        fixedHeight
      />
    </>
  )
}

export default function PngChunkInspector() {
  const t = useTranslations('pngChunkInspector')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const inputRef = useRef<HTMLInputElement>(null)
  const browseRef = useRef<HTMLButtonElement>(null)
  const requestId = useRef(0)
  const [inspection, setInspection] = useState<Inspection>()
  const error = inspection?.kind === 'error' ? inspection.error : undefined

  function showReport(bytes: Uint8Array, filename?: string) {
    try {
      setInspection({ kind: 'result', report: inspectPng(bytes), filename })
    } catch (error) {
      if (!(error instanceof PngError)) throw error
      setInspection({ kind: 'error', error })
    }
  }

  async function loadFile(file: File) {
    const request = ++requestId.current
    if (file.size > PNG_MAX_BYTES) {
      setInspection({ kind: 'error', error: new PngError('size') })
      return
    }
    setInspection({ kind: 'reading' })
    let bytes: ArrayBuffer
    try {
      bytes = await file.arrayBuffer()
    } catch {
      if (request === requestId.current) setInspection({ kind: 'error', error: 'read' })
      return
    }
    if (request === requestId.current) showReport(new Uint8Array(bytes), file.name)
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <input
          ref={inputRef}
          type="file"
          hidden
          accept=".png,.apng,image/png,image/apng"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void loadFile(file)
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            ref={browseRef}
            type="button"
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
            aria-invalid={error ? true : undefined}
            onClick={() => inputRef.current?.click()}
          >{t('chooseFile')}</Button>
          <Button type="button" variant="outline" onClick={() => {
            ++requestId.current
            showReport(PNG_EXAMPLE)
          }}>{shared('example')}</Button>
          <Button type="button" variant="outline" onClick={() => {
            ++requestId.current
            setInspection(undefined)
            browseRef.current?.focus()
          }}>{shared('clear')}</Button>
        </div>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t('hint', { size: number.format(maxMiB), chunks: number.format(PNG_MAX_CHUNKS) })}
        </p>
        {error && <div id={`${id}-error`}>
          <ErrorMessage>{error === 'read' ? t('errors.read') : t(`errors.${error.code}`, {
            offset: number.format(error.offset),
            size: number.format(maxMiB),
            chunks: number.format(PNG_MAX_CHUNKS),
          })}</ErrorMessage>
        </div>}
      </Panel>
      <Panel title={shared('result')}>
        {inspection?.kind === 'result'
          ? <PngReport key={requestId.current} report={inspection.report} filename={inspection.filename} />
          : <p role="status" className="text-sm text-muted-foreground">
            {t(inspection?.kind === 'reading' ? 'reading' : 'empty')}
          </p>}
      </Panel>
    </Workbench>
  )
}
