import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useLocale, useTranslations } from '@/i18n/compat'
import { inspectWebp, WEBP_EXAMPLE, WEBP_MAX_BYTES, WEBP_MAX_CHUNKS, WEBP_MAX_FRAMES, WebpError, type WebpReport } from '@/lib/webp-animation-inspector'
import { ErrorMessage, Output, Panel, Workbench } from './workbench'

const id = 'webp-animation-inspector'
const pageSize = 20
const maxMiB = WEBP_MAX_BYTES / 1024 / 1024
type Inspection =
  | { kind: 'reading' }
  | { kind: 'error'; error: WebpError | 'read' }
  | { kind: 'report'; report: WebpReport; filename?: string }

function Report({ report, filename }: { report: WebpReport; filename?: string }) {
  const t = useTranslations('webpAnimation')
  const navigation = useTranslations('catalogNavigation')
  const { format } = new Intl.NumberFormat(useLocale())
  const [page, setPage] = useState(1)
  const { width, height } = report.canvas
  const facts: [string, ReactNode][] = [[t('canvas'), <bdi dir="ltr">{format(width)} × {format(height)}</bdi>]]
  if (report.kind === 'animated') {
    facts.push(
      [t('frameCount'), <bdi>{format(report.frames.length)}</bdi>],
      [t('cycleDuration'), <bdi>{format(report.animation.durationMs)}</bdi>],
      [t('loopCount'), report.animation.loopCount ? <bdi>{format(report.animation.loopCount)}</bdi> : t('infinite')],
      [t('backgroundRgba'), <bdi dir="ltr" className="font-mono">{report.animation.backgroundRgba}</bdi>],
    )
  } else {
    facts.push(
      [t('codec'), <bdi>{report.image.codec}</bdi>],
      [t('alpha'), t(report.image.alphaHint ? 'alphaPresent' : 'alphaUnmarked')],
    )
  }

  return (
    <>
      <p role="status" className="break-words text-sm text-muted-foreground">
        <bdi>{filename ?? t('exampleFile')}</bdi> · {t(report.kind)}
      </p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-md border bg-muted/40 p-3 break-words">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {report.trailingBytes > 0 && <p className="text-sm text-muted-foreground">
        {t('trailing', { bytes: format(report.trailingBytes) })}
      </p>}
      {report.kind === 'animated' && <>
        <p className="text-sm text-muted-foreground">{t('tableHint')}</p>
        <div role="region" aria-label={t('timeline')} tabIndex={0}
          className="overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full text-sm whitespace-nowrap">
            <caption className="sr-only">{t('timeline')}</caption>
            <thead className="bg-muted/50">
              <tr>
                {['frame', 'start', 'duration', 'rectangle', 'codec', 'blend', 'disposal'].map(key =>
                  <th scope="col" key={key} className="p-2.5 text-start font-medium">{t(key)}</th>,
                )}
              </tr>
            </thead>
            <tbody>
              {report.frames.slice((page - 1) * pageSize, page * pageSize).map(frame => (
                <tr key={frame.index} className="border-t">
                  <th scope="row" className="p-2.5 text-start font-medium"><bdi>{format(frame.index)}</bdi></th>
                  <td className="p-2.5"><bdi>{format(frame.startMs)}</bdi></td>
                  <td className="p-2.5"><bdi>{format(frame.durationMs)}</bdi></td>
                  <td className="p-2.5"><bdi dir="ltr">{format(frame.x)}, {format(frame.y)} · {format(frame.width)} × {format(frame.height)}</bdi></td>
                  <td className="p-2.5"><bdi>{frame.codec}</bdi></td>
                  <td className="p-2.5">{t(frame.blend === 'alpha' ? 'alphaBlend' : 'replace')}</td>
                  <td className="p-2.5">{t(frame.disposal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {report.frames.length > pageSize && <nav aria-label={t('timeline')} className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            {navigation('previous')}
          </Button>
          <span role="status" className="text-sm text-muted-foreground">
            {navigation('page', { page: format(page), pages: format(Math.ceil(report.frames.length / pageSize)) })}
          </span>
          <Button type="button" variant="outline" disabled={page * pageSize >= report.frames.length} onClick={() => setPage(page + 1)}>
            {navigation('next')}
          </Button>
        </nav>}
      </>}
      <Output value={JSON.stringify(report, null, 2)} label={t('report')}
        filename="webp-report.json" mimeType="application/json;charset=utf-8" fixedHeight />
    </>
  )
}

export default function WebpAnimationInspector() {
  const t = useTranslations('webpAnimation')
  const shared = useTranslations('workbench')
  const { format } = new Intl.NumberFormat(useLocale())
  const fileInput = useRef<HTMLInputElement>(null)
  const fileButton = useRef<HTMLButtonElement>(null)
  const request = useRef(0)
  const [inspection, setInspection] = useState<Inspection>()
  const error = inspection?.kind === 'error' ? inspection.error : undefined
  const size = format(maxMiB)

  function inspect(bytes: Uint8Array, filename?: string) {
    try {
      setInspection({ kind: 'report', report: inspectWebp(bytes), filename })
    } catch (error) {
      setInspection({ kind: 'error', error: error instanceof WebpError ? error : 'read' })
      fileButton.current?.focus()
    }
  }

  async function open(file: File) {
    const current = ++request.current
    if (file.size > WEBP_MAX_BYTES) {
      setInspection({ kind: 'error', error: new WebpError('size') })
      fileButton.current?.focus()
      return
    }
    setInspection({ kind: 'reading' })
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (current === request.current) inspect(bytes, file.name)
    } catch {
      if (current !== request.current) return
      setInspection({ kind: 'error', error: 'read' })
      fileButton.current?.focus()
    }
  }

  return (
    <Workbench toolId={id}>
      <Panel title={shared('input')}>
        <input ref={fileInput} type="file" hidden accept=".webp,image/webp"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void open(file)
          }} />
        <div className="flex flex-wrap gap-2">
          <Button ref={fileButton} type="button" onClick={() => fileInput.current?.click()}
            aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}>
            {t('choose')}
          </Button>
          <Button type="button" variant="outline" onClick={() => {
            ++request.current
            inspect(Uint8Array.from(atob(WEBP_EXAMPLE), char => char.charCodeAt(0)))
          }}>{shared('example')}</Button>
          <Button type="button" variant="outline" onClick={() => {
            ++request.current
            setInspection(undefined)
            fileButton.current?.focus()
          }}>{shared('clear')}</Button>
        </div>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t('hint', { size, frames: format(WEBP_MAX_FRAMES), chunks: format(WEBP_MAX_CHUNKS) })}
        </p>
        {error && <div id={`${id}-error`}><ErrorMessage>
          {error === 'read' ? t('errors.read') : t(`errors.${error.code}`, {
            size, offset: format(error.offset), frames: format(WEBP_MAX_FRAMES), chunks: format(WEBP_MAX_CHUNKS),
          })}
        </ErrorMessage></div>}
      </Panel>
      <Panel title={shared('result')}>
        {inspection?.kind === 'report'
          ? <Report key={request.current} report={inspection.report} filename={inspection.filename} />
          : <p role="status" className="text-sm text-muted-foreground">
            {t(inspection?.kind === 'reading' ? 'reading' : 'empty')}
          </p>}
      </Panel>
    </Workbench>
  )
}
