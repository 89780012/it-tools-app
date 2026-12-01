import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { applyCssTransform, CssTransformError, formatCssMatrix, parseCssTransform, parseTransformPoint } from '@/lib/css-transform-matrix'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

export function CssTransformMatrix() {
  const t = useTranslations('cssTransformMatrix')
  const w = useTranslations('workbench')
  const [source, setSource] = useState('')
  const [point, setPoint] = useState('')
  const [result, setResult] = useState<{ matrix: string; point?: string }>()
  const [error, setError] = useState<CssTransformError>()
  const sourceRef = useRef<HTMLTextAreaElement>(null)
  const pointRef = useRef<HTMLInputElement>(null)
  const pointError = error?.code === 'point' || error?.code === 'pointOverflow'

  function reset() {
    setResult(undefined)
    setError(undefined)
  }

  function update(nextSource: string, nextPoint: string) {
    setSource(nextSource)
    setPoint(nextPoint)
    reset()
    sourceRef.current?.focus()
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    reset()
    try {
      const matrix = parseCssTransform(source)
      const coordinates = parseTransformPoint(point)
      const mapped = coordinates && applyCssTransform(matrix, coordinates)
      setResult({ matrix: formatCssMatrix(matrix), point: mapped?.join(', ') })
    } catch (caught) {
      if (!(caught instanceof CssTransformError)) throw caught
      setError(caught)
      const focusRef = caught.code === 'point' || caught.code === 'pointOverflow' ? pointRef : sourceRef
      focusRef.current?.focus()
    }
  }

  const errorText = error && t(`errors.${error.code}`, { position: error.position })
  return (
    <Workbench toolId="css-transform-matrix">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form className="space-y-4" onSubmit={calculate}>
            <Field label={t('source')} htmlFor="transform-source">
              <Textarea id="transform-source" ref={sourceRef} value={source} dir="ltr" spellCheck={false} autoComplete="off"
                className="h-28 field-sizing-fixed font-mono"
                aria-invalid={!!error && !pointError}
                aria-describedby={error && !pointError ? 'transform-source-hint transform-source-error' : 'transform-source-hint'}
                onChange={event => { setSource(event.target.value); reset() }} />
              <p id="transform-source-hint" className="text-sm text-muted-foreground">{t('sourceHint')}</p>
              {error && !pointError && <div id="transform-source-error"><ErrorMessage>{errorText}</ErrorMessage></div>}
            </Field>
            <Field label={t('point')} htmlFor="transform-point">
              <Input id="transform-point" ref={pointRef} value={point} dir="ltr" autoComplete="off" spellCheck={false}
                className="font-mono" aria-invalid={pointError}
                aria-describedby={pointError ? 'transform-point-hint transform-point-error' : 'transform-point-hint'}
                onChange={event => { setPoint(event.target.value); reset() }} />
              <p id="transform-point-hint" className="text-sm text-muted-foreground">{t('pointHint')}</p>
              {pointError && <div id="transform-point-error"><ErrorMessage>{errorText}</ErrorMessage></div>}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('run')}</Button>
              <Button type="button" variant="outline" onClick={() => update('translate(40px, 20px) scale(2, 3) rotate(90deg)', '10, 5')}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => update('', '')}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          {result ? <>
            <p role="status" className="sr-only">{t('done')}{result.point && <> <bdi dir="ltr">({result.point})</bdi></>}</p>
            <div className="[&_textarea]:h-24 [&_textarea]:min-h-0 [&_textarea]:field-sizing-fixed">
              <Output key={result.matrix} value={result.matrix} label={t('matrix')} filename="transform-matrix.txt" />
            </div>
            {result.point && <dl className="space-y-2 rounded-md border p-3 text-sm">
              <dt className="font-medium">{t('mapped')}</dt>
              <dd data-testid="mapped-point" className="break-all font-mono"><bdi dir="ltr">({result.point})</bdi></dd>
            </dl>}
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </Panel>
      </div>
    </Workbench>
  )
}
