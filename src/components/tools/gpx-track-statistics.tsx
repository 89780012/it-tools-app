import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { gpxFileLimit, gpxPointLimit, gpxTextLimit } from '@/lib/gpx-to-geojson'
import { analyzeGpxTrack, gpxStatisticsExample, type GpxStatisticsResult } from '@/lib/gpx-track-statistics'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'gpx-track-statistics'
const sourceId = `${id}-source`
const hintId = `${id}-hint`
const errorId = `${id}-error`
const segmentsPerPage = 10
type Report = Extract<GpxStatisticsResult, { ok: true }>['report']
type FileError = 'fileLimit' | 'fileRead' | 'fileEncoding'

function TrackResults({ report }: { report: Report }) {
  const t = useTranslations('gpxTrackStatistics')
  const navigation = useTranslations('catalogNavigation')
  const locale = useLocale()
  const [page, setPage] = useState(0)
  const numbers = new Intl.NumberFormat(locale)
  const kilometers = new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilometer', maximumFractionDigits: 3 })
  const meters = new Intl.NumberFormat(locale, { style: 'unit', unit: 'meter', maximumFractionDigits: 1 })
  const distance = (value: number) => kilometers.format(value / 1000)
  const elevation = (value: number | null) => value === null ? t('unavailable') : meters.format(value)
  const { summary, segments } = report
  const pages = Math.ceil(segments.length / segmentsPerPage)
  const rows = segments.slice(page * segmentsPerPage, (page + 1) * segmentsPerPage)
  const json = useMemo(() => JSON.stringify(report, null, 2), [report])
  const metrics = [
    ['distance', distance(summary.distanceMeters)],
    ['ascent', elevation(summary.ascentMeters)],
    ['descent', elevation(summary.descentMeters)],
    ['lowest', elevation(summary.minElevationMeters)],
    ['highest', elevation(summary.maxElevationMeters)],
  ]

  return (
    <>
      <dl className="grid grid-cols-2 gap-2" data-testid="gpx-summary">
        {metrics.map(([key, value]) => (
          <div key={key} className="min-w-0 wrap-anywhere rounded-md border bg-muted/40 p-3">
            <dt className="text-xs text-muted-foreground">{t(key)}</dt>
            <dd className="text-base font-semibold tabular-nums"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground" data-testid="gpx-elevation-coverage">
        {t('coverage', { covered: numbers.format(summary.elevationPairs), total: numbers.format(summary.pairs) })}
      </p>
      <div className="space-y-2">
        <div role="region" aria-labelledby={`${id}-segments`} tabIndex={0}
          className="overflow-x-auto rounded-md border focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <table className="w-full text-start text-sm">
            <caption id={`${id}-segments`} className="px-3 py-2 text-start font-medium">{t('segments')}</caption>
            <thead className="border-y bg-muted/40 text-xs">
              <tr>
                {['segment', 'points', 'distance', 'ascent', 'descent'].map(key => (
                  <th key={key} scope="col" className="px-3 py-2 text-start font-medium">{t(key)}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(row => (
                <tr key={`${row.track}-${row.segment}`}>
                  <th scope="row" className="whitespace-nowrap px-3 py-2 text-start font-medium">
                    {t('row', { track: numbers.format(row.track), segment: numbers.format(row.segment) })}
                  </th>
                  <td className="px-3 py-2 tabular-nums">{numbers.format(row.points)}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums"><bdi>{distance(row.distanceMeters)}</bdi></td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums"><bdi>{elevation(row.ascentMeters)}</bdi></td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums"><bdi>{elevation(row.descentMeters)}</bdi></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
              {navigation('previous')}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={page + 1 === pages} onClick={() => setPage(page + 1)}>
              {navigation('next')}
            </Button>
            <p role="status" className="text-sm text-muted-foreground">
              {t('page', { page: numbers.format(page + 1), pages: numbers.format(pages) })}
            </p>
          </div>
        )}
      </div>
      <Output value={json} filename="gpx-track-statistics.json" mimeType="application/json"
        label={t('report')} copyError={t('copyError')} showPreview={false} />
    </>
  )
}

export default function GpxTrackStatistics() {
  const t = useTranslations('gpxTrackStatistics')
  const shared = useTranslations('workbench')
  const numbers = new Intl.NumberFormat(useLocale())
  const sourceField = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileRead = useRef(0)
  const [source, setSource] = useState('')
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<FileError>()
  const [result, setResult] = useState<GpxStatisticsResult>()
  const report = result?.ok ? result.report : undefined
  const failure = result?.ok === false ? result : undefined
  const error = fileError ? t(`errors.${fileError}`) : failure && t(`errors.${failure.error}`, {
    limit: numbers.format(gpxTextLimit),
    points: numbers.format(gpxPointLimit),
    ...('index' in failure && { index: numbers.format(failure.index) }),
  })

  function replaceSource(value: string) {
    fileRead.current++
    setSource(value)
    setFileName('')
    setReading(false)
    setFileError(undefined)
    setResult(undefined)
  }

  function reset(value: string) {
    replaceSource(value)
    sourceField.current?.focus()
  }

  async function openFile(file: File) {
    replaceSource('')
    const read = fileRead.current
    setFileName(file.name)
    if (file.size > gpxFileLimit) {
      setFileError('fileLimit')
      return
    }
    setReading(true)
    try {
      const bytes = await file.arrayBuffer()
      if (fileRead.current !== read) return
      try {
        setSource(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
      } catch {
        setFileError('fileEncoding')
      }
    } catch {
      if (fileRead.current === read) setFileError('fileRead')
    } finally {
      if (fileRead.current === read) setReading(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading || fileError) return
    const next = analyzeGpxTrack(source)
    setResult(next)
    if (!next.ok) sourceField.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        <Panel title={shared('input')}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <input type="file" hidden ref={fileInput} accept=".gpx,.xml,application/gpx+xml,application/xml,text/xml"
              onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void openFile(file)
              }} />
            <Button type="button" variant="outline" aria-describedby={fileError ? errorId : undefined}
              onClick={() => fileInput.current?.click()}>{t('openFile')}</Button>
            <p role="status" className="empty:hidden break-all text-sm text-muted-foreground">
              {reading ? t('reading') : fileName && <bdi>{fileName}</bdi>}
            </p>
            <Field label={t('source')} htmlFor={sourceId}>
              <Textarea id={sourceId} ref={sourceField} value={source} dir="ltr" wrap="off" required spellCheck={false}
                autoCapitalize="off" autoCorrect="off" className="h-64 field-sizing-fixed font-mono"
                aria-invalid={failure ? true : undefined} aria-describedby={failure ? `${hintId} ${errorId}` : hintId}
                onChange={event => replaceSource(event.currentTarget.value)} />
              <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            </Field>
            {error && <div id={errorId}><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={reading || Boolean(fileError)}>{t('analyze')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(gpxStatisticsExample)}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={() => reset('')}>{shared('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className="text-sm text-muted-foreground" data-testid="gpx-counts">
            {report ? t('counts', {
              tracks: numbers.format(report.summary.tracks),
              segments: numbers.format(report.summary.segments),
              points: numbers.format(report.summary.points),
            }) : t('empty')}
          </p>
          {report && <TrackResults report={report} />}
        </Panel>
      </div>
    </Workbench>
  )
}
