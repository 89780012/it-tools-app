import { useMemo, useRef, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { gitPatchExample, patchFileLimit, patchTextLimit, summarizeGitPatch, type PatchReport } from '@/lib/git-patch-stats'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'git-patch-stats'
const pageSize = 20

function displayPath(path: string) {
  return path.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, char =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
}

function PatchFiles({ report, format }: { report: PatchReport; format: Intl.NumberFormat }) {
  const t = useTranslations('gitPatchStats')
  const [page, setPage] = useState(1)
  const pageCount = Math.ceil(report.files.length / pageSize)
  const offset = (page - 1) * pageSize

  return (
    <Panel title={t('fileChanges')}>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full table-fixed text-sm">
          <caption className="sr-only">{t('fileChanges')}</caption>
          <thead className="bg-muted/60">
            <tr>
              <th scope="col" className="p-2 text-start">{t('path')}</th>
              <th scope="col" className="w-[26%] wrap-anywhere p-2 text-start sm:w-36">{t('change')}</th>
              <th scope="col" className="w-12 px-1.5 py-2 text-end sm:w-24 sm:px-2"><span className="sr-only">{t('addedLines')}</span><span aria-hidden="true">+</span></th>
              <th scope="col" className="w-12 px-1.5 py-2 text-end sm:w-24 sm:px-2"><span className="sr-only">{t('removedLines')}</span><span aria-hidden="true">−</span></th>
            </tr>
          </thead>
          <tbody>
            {report.files.slice(offset, offset + pageSize).map((file, index) => {
              const paths = file.oldPath === file.newPath || file.oldPath === null || file.newPath === null
                ? [file.newPath ?? file.oldPath!]
                : [file.oldPath, file.newPath]
              return (
                <tr key={offset + index} className="border-t align-top">
                  <th scope="row" className="p-2 text-start font-normal">
                    {paths.map((path, pathIndex) => {
                      const value = displayPath(path)
                      if (paths.length === 1) {
                        return <bdi key={pathIndex} dir="ltr" className="line-clamp-4 wrap-anywhere font-mono text-xs sm:line-clamp-2" title={value}>{value}</bdi>
                      }
                      return (
                        <span key={pathIndex} className="mb-1 block text-xs last:mb-0">
                          <span className="text-muted-foreground">{t(pathIndex === 0 ? 'from' : 'to')}</span>
                          <bdi dir="ltr" className="line-clamp-4 wrap-anywhere font-mono sm:line-clamp-2" title={value}>{value}</bdi>
                        </span>
                      )
                    })}
                  </th>
                  <td className="wrap-anywhere p-2">
                    {t(`statuses.${file.status}`)}
                    {file.binary && <span className="block text-xs text-muted-foreground">{t('binary')}</span>}
                  </td>
                  {[file.additions, file.deletions].map((count, index) => (
                    <td key={index} className="wrap-anywhere px-1.5 py-2 text-end text-xs tabular-nums sm:px-2 sm:text-sm">
                      {count === null ? <><span className="sr-only">{t('noLineCount')}</span><span aria-hidden="true">—</span></> : <bdi>{format.format(count)}</bdi>}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav aria-label={t('fileChanges')} className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>{t('previous')}</Button>
          <span role="status" className="text-sm">{t('page', { current: format.format(page), total: format.format(pageCount) })}</span>
          <Button type="button" variant="outline" size="sm" disabled={page === pageCount} onClick={() => setPage(page + 1)}>{t('next')}</Button>
        </nav>
      )}
    </Panel>
  )
}

export function GitPatchStats() {
  const t = useTranslations('gitPatchStats')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale())
  const [source, setSource] = useState('')
  const [outcome, setOutcome] = useState<ReturnType<typeof summarizeGitPatch>>()
  const input = useRef<HTMLTextAreaElement>(null)
  const limits = { chars: format.format(patchTextLimit), files: format.format(patchFileLimit) }
  const issue = outcome?.ok === false ? outcome.issue : undefined
  const error = issue && t(`errors.${issue.code}`, 'line' in issue ? { line: format.format(issue.line) } : limits)
  const report = outcome?.ok ? outcome.report : undefined
  const json = useMemo(() => report ? JSON.stringify(report, null, 2) : '', [report])

  function update(value: string) {
    setSource(value)
    setOutcome(undefined)
  }

  function reset(value: string) {
    update(value)
    requestAnimationFrame(() => {
      const field = input.current
      if (!field) return
      field.focus()
      field.setSelectionRange(0, 0)
      field.scrollTop = 0
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const calculation = summarizeGitPatch(source)
    setOutcome(calculation)
    if (!calculation.ok) input.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('source')} htmlFor="git-patch-source">
              <Textarea ref={input} id="git-patch-source" dir="ltr" spellCheck={false} autoComplete="off" value={source}
                className="h-56 field-sizing-fixed font-mono leading-5" aria-required="true" aria-invalid={!!error}
                aria-describedby={error ? 'git-patch-hint git-patch-error' : 'git-patch-hint'}
                onChange={event => update(event.target.value)} />
              <p id="git-patch-hint" className="text-sm text-muted-foreground">{t('hint', limits)}</p>
            </Field>
            {error && <div id="git-patch-error"><ErrorMessage>{error}</ErrorMessage></div>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('analyze')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(gitPatchExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset('')}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm text-muted-foreground">
            {report ? t('ready', { count: format.format(report.fileCount) }) : t('waiting')}
          </p>
          {report && (
            <>
              <dl className="grid grid-cols-2 gap-2">
                {([
                  ['changedFiles', report.fileCount],
                  ['addedLines', report.additions],
                  ['removedLines', report.deletions],
                  ['binaryFiles', report.binaryFiles],
                ] as const).map(([key, value]) => (
                  <div key={key} className="min-w-0 rounded-md border p-2.5">
                    <dt className="hyphens-auto wrap-anywhere text-xs text-muted-foreground">{t(key)}</dt>
                    <dd className="mt-1 text-base font-semibold tabular-nums"><bdi>{format.format(value)}</bdi></dd>
                  </div>
                ))}
              </dl>
              <Output label={t('report')} value={json} filename="git-patch-stats.json" mimeType="application/json"
                fixedHeight textareaClassName="h-36 min-h-36" />
            </>
          )}
        </Panel>
      </div>
      {report && <PatchFiles report={report} format={format} />}
    </Workbench>
  )
}
