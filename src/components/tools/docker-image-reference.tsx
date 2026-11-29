import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { parseImageReference, ImageReferenceError, type ImageReference } from '@/lib/docker-image-reference'

export function DockerImageReference() {
  const t = useTranslations('dockerImageReference'), w = useTranslations('workbench')
  const [input, setInput] = useState(''), [result, setResult] = useState<ImageReference>()
  const [error, setError] = useState<ImageReferenceError>()
  const ref = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(parseImageReference(input)) }
    catch (caught) {
      if (!(caught instanceof ImageReferenceError)) throw caught
      setError(caught); ref.current?.focus()
    }
  }
  const report = result ? [
    ...(['registry', 'repository', 'tag', 'digest', 'normalized', 'pullTarget'] as const).map(key => `${t(key)}: ${result[key] ?? t('none')}`),
    `${t('resolution')}: ${t(result.digest ? 'pinned' : 'mutable')}`,
  ].join('\n') : ''
  return <Workbench toolId="docker-image-reference">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('input')} htmlFor="image-reference-input">
            <Input id="image-reference-input" ref={ref} value={input} dir="ltr" autoComplete="off" spellCheck={false}
              className="font-mono" aria-invalid={!!error} aria-describedby={`image-reference-hint${error ? ' image-reference-error' : ''}`}
              onChange={event => { setInput(event.target.value); reset() }} />
          </Field>
          <p id="image-reference-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="image-reference-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInput(`ghcr.io/acme/api:1.2@sha256:${'a'.repeat(64)}`); reset(); ref.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); ref.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'normalizationHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t(result.digest ? 'pinned' : 'mutable')}</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {(['registry', 'repository', 'tag', 'digest'] as const).map(key => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd data-testid={`image-${key}`} dir={result[key] === null ? 'auto' : 'ltr'} className="mt-1 break-all font-mono">{result[key] ?? t('none')}</dd>
            </div>)}
          </dl>
          <div className="space-y-4 [&_textarea]:field-sizing-fixed [&_textarea]:max-h-64">
            <div className="[&_textarea]:min-h-24"><Output key={'n' + result.normalized} label={t('normalized')} value={result.normalized} filename="image-reference.txt" /></div>
            <div className="[&_textarea]:min-h-24"><Output key={'p' + result.normalized} label={t('pullTarget')} value={result.pullTarget} filename="image-pull-target.txt" /></div>
            <Output key={'r' + result.normalized} label={t('report')} value={report} filename="image-reference-report.txt" dir="auto" />
            <Output key={'j' + result.normalized} label={t('json')} value={JSON.stringify(result, null, 2)} filename="image-reference.json" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
