import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { shiftSrt, srtTime, SrtError, SRT_EXAMPLE, type SrtResult } from '@/lib/srt-time-shifter'

export function SrtTimeShifter() {
  const t = useTranslations('srtTimeShifter'), w = useTranslations('workbench')
  const [source, setSource] = useState(''), [offset, setOffset] = useState('0')
  const [result, setResult] = useState<SrtResult>(), [error, setError] = useState<SrtError>()
  const sourceRef = useRef<HTMLTextAreaElement>(null), offsetRef = useRef<HTMLInputElement>(null)
  const reset = () => { setResult(undefined); setError(undefined) }
  function run(event: FormEvent) {
    event.preventDefault(); reset()
    try { setResult(shiftSrt(source, offset)) }
    catch (caught) {
      if (!(caught instanceof SrtError)) throw caught
      setError(caught); (caught.field === 'offset' ? offsetRef : sourceRef).current?.focus()
    }
  }
  return <Workbench toolId="srt-time-shifter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('source')} htmlFor="srt-source">
            <Textarea id="srt-source" ref={sourceRef} value={source} dir="ltr" spellCheck={false} autoComplete="off"
              className="h-72 min-h-72 max-h-96 field-sizing-fixed font-mono text-sm" aria-invalid={error?.field === 'source'}
              aria-describedby={`srt-source-hint${error?.field === 'source' ? ' srt-error' : ''}`}
              onChange={event => { setSource(event.target.value); reset() }} />
          </Field>
          <p id="srt-source-hint" className="text-sm text-muted-foreground">{t('sourceHint')}</p>
          <Field label={t('offset')} htmlFor="srt-offset">
            <Input id="srt-offset" ref={offsetRef} value={offset} dir="ltr" autoComplete="off" spellCheck={false}
              className="font-mono" aria-invalid={error?.field === 'offset'}
              aria-describedby={`srt-offset-hint${error?.field === 'offset' ? ' srt-error' : ''}`}
              onChange={event => { setOffset(event.target.value); reset() }} />
          </Field>
          <p id="srt-offset-hint" className="text-sm text-muted-foreground">{t('offsetHint')}</p>
          <div id="srt-error"><ErrorMessage>{error && t(`errors.${error.code}`, { cue: error.cue })}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setSource(SRT_EXAMPLE); setOffset('1500'); reset(); sourceRef.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setSource(''); setOffset('0'); reset(); sourceRef.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('helpTitle')}</summary>
          <div className="mt-3 space-y-3 text-muted-foreground">{['syntaxHelp', 'shiftHelp', 'privacyHelp'].map(key => <p key={key}>{t(key)}</p>)}</div>
        </details>
      </Panel>
      <Panel title={w('result')}>
        {result ? <>
          <p role="status" className="text-sm">{t('success', { count: result.count })}</p>
          <dl className="grid gap-3 sm:grid-cols-2">
            {([['applied', `${result.offset > 0 ? '+' : ''}${result.offset}`], ['earliest', srtTime(result.earliest)], ['latest', srtTime(result.latest)]] as const).map(([key, value]) =>
              <div key={key} className="min-w-0 rounded-md border p-3"><dt className="text-sm text-muted-foreground">{t(key)}</dt>
                <dd dir="ltr" className="mt-1 break-all font-mono">{value}</dd></div>)}
          </dl>
          <div className="[&_textarea]:field-sizing-fixed [&_textarea]:h-80 [&_textarea]:min-h-80 [&_textarea]:max-h-80">
            <Output key={result.output} label={t('output')} value={result.output} filename="shifted-subtitles.srt" />
          </div>
        </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      </Panel>
    </div>
  </Workbench>
}
