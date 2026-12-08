import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale, useTranslations } from '@/i18n/compat'
import { createWavExample, inspectWav, WAV_MAX_BYTES, WAV_MAX_CHUNKS, WavError } from '@/lib/wav-file-inspector'
import { ErrorMessage, Output, Panel, Workbench } from './workbench'

const id = 'wav-file-inspector'
const pageSize = 12
type Report = ReturnType<typeof inspectWav>
type Inspection =
  | { kind: 'reading' }
  | { kind: 'error'; error: WavError | 'read' }
  | { kind: 'result'; report: Report; name?: string }

function WavReport({ report, name }: { report: Report; name?: string }) {
  const t = useTranslations('wavInspector')
  const navigation = useTranslations('catalogNavigation')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const seconds = new Intl.NumberFormat(locale, {
    style: 'unit', unit: 'second', maximumSignificantDigits: 8,
  })
  const [page, setPage] = useState(1)
  const pages = Math.ceil(report.chunks.length / pageSize)
  const start = (page - 1) * pageSize
  const facts = [
    [t('codec'), t(report.codec)],
    [t('sampleRate'), number.format(report.sampleRateHz) + ' Hz'],
    [t('channels'), number.format(report.channels)],
    [t('bitDepth'), number.format(report.bitsPerSample)],
    [t('validBits'), number.format(report.validBitsPerSample)],
    [t('frames'), number.format(report.sampleFrames)],
    [t('duration'), seconds.format(report.durationSeconds)],
    [t('dataSize'), number.format(report.dataBytes)],
  ]

  return (
    <>
      <p role="status" className="text-sm wrap-anywhere">
        <bdi>{name ?? t('exampleFile')}</bdi>{' · '}
        {t('summary', { count: number.format(report.chunks.length), bytes: number.format(report.fileBytes) })}
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-md border bg-muted/40 p-3 wrap-anywhere">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      {report.trailingBytes > 0 && (
        <p className="text-sm text-muted-foreground">{t('trailing', { count: number.format(report.trailingBytes) })}</p>
      )}
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full table-fixed text-start text-sm">
          <caption className="border-b px-3 py-2 text-start text-sm font-medium">{t('chunkTable')}</caption>
          <thead className="bg-muted/50">
            <tr>
              {['chunkId', 'offset', 'chunkSize'].map(key => (
                <th scope="col" key={key} className="p-2 text-start text-xs font-medium wrap-anywhere">{t(key)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.chunks.slice(start, start + pageSize).map(chunk => (
              <tr key={chunk.offset} className="border-t">
                <th scope="row" className="p-2 text-start font-mono font-normal wrap-anywhere">
                  <bdi dir="ltr">{JSON.stringify(chunk.id)}</bdi>
                </th>
                <td className="p-2 tabular-nums wrap-anywhere"><bdi>{number.format(chunk.offset)}</bdi></td>
                <td className="p-2 tabular-nums wrap-anywhere"><bdi>{number.format(chunk.size)}</bdi></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav aria-label={t('chunkTable')} className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: number.format(page), pages: number.format(pages) })}
          </span>
          <Button type="button" variant="outline" disabled={page === pages} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
        </nav>
      )}
      <Output
        label={t('report')}
        value={JSON.stringify(report, null, 2)}
        filename="wav-report.json"
        mimeType="application/json"
        fixedHeight
      />
    </>
  )
}

export default function WavFileInspector() {
  const t = useTranslations('wavInspector')
  const shared = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const inputRef = useRef<HTMLInputElement>(null)
  const browseRef = useRef<HTMLButtonElement>(null)
  const requestId = useRef(0)
  const [inspection, setInspection] = useState<Inspection>()
  const error = inspection?.kind === 'error' ? inspection.error : undefined
  const limits = { size: number.format(WAV_MAX_BYTES / (1024 * 1024)), chunks: number.format(WAV_MAX_CHUNKS) }

  async function loadFile(file: File) {
    const request = ++requestId.current
    if (file.size > WAV_MAX_BYTES) {
      setInspection({ kind: 'error', error: new WavError('size') })
      return
    }
    setInspection({ kind: 'reading' })
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (request !== requestId.current) return
      setInspection({ kind: 'result', report: inspectWav(bytes), name: file.name })
    } catch (cause) {
      if (request === requestId.current) {
        setInspection({ kind: 'error', error: cause instanceof WavError ? cause : 'read' })
      }
    }
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <input ref={inputRef} type="file" hidden accept=".wav,.wave,audio/wav,audio/x-wav"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void loadFile(file)
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" ref={browseRef}
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ''}`}
            aria-invalid={error ? true : undefined}
            onClick={() => inputRef.current?.click()}
          >{t('chooseFile')}</Button>
          <Button type="button" variant="outline" onClick={() => {
            ++requestId.current
            setInspection({ kind: 'result', report: inspectWav(createWavExample()) })
          }}>{shared('example')}</Button>
          <Button type="button" variant="outline" onClick={() => {
            ++requestId.current
            setInspection(undefined)
            browseRef.current?.focus()
          }}>{shared('clear')}</Button>
        </div>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">{t('hint', limits)}</p>
        {error && (
          <div id={`${id}-error`}>
            <ErrorMessage>{error === 'read' ? t('errors.read') : t(`errors.${error.code}`, {
              ...limits, offset: number.format(error.offset),
            })}</ErrorMessage>
          </div>
        )}
      </Panel>
      <Panel title={shared('result')}>
        {inspection?.kind === 'result'
          ? <WavReport key={requestId.current} report={inspection.report} name={inspection.name} />
          : <p role="status" className="text-sm text-muted-foreground">{t(inspection?.kind === 'reading' ? 'reading' : 'empty')}</p>}
      </Panel>
    </Workbench>
  )
}
