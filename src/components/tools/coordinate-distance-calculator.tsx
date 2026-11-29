import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { COORDINATE_FIELDS, coordinateDistance, CoordinateDistanceError, distanceNumber as number,
  type CoordinateInputs, type CoordinateField, type CoordinateDistanceResult } from '@/lib/coordinate-distance';

const empty: CoordinateInputs = { latitudeA: '', longitudeA: '', latitudeB: '', longitudeB: '' };
export function CoordinateDistanceCalculator() {
  const t = useTranslations('coordinateDistance'), w = useTranslations('workbench');
  const [inputs, setInputs] = useState<CoordinateInputs>({ ...empty });
  const [result, setResult] = useState<CoordinateDistanceResult>(), [error, setError] = useState<CoordinateDistanceError>();
  const refs = useRef<Partial<Record<CoordinateField, HTMLInputElement | null>>>({});
  const reset = () => { setResult(undefined); setError(undefined); };
  const focus = () => refs.current.latitudeA?.focus();
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(coordinateDistance(inputs)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof CoordinateDistanceError)) throw caught;
      setResult(undefined); setError(caught); refs.current[caught.field]?.focus();
    }
  }
  const rows = result ? [
    ['kilometers', number(result.meters / 1000, 3)], ['miles', number(result.meters / 1609.344, 3)],
    ['nauticalMiles', number(result.meters / 1852, 3)], ['angle', number(result.angle)],
    ['bearingAB', result.bearingAB === null ? t('unavailable') : number(result.bearingAB)],
    ['bearingBA', result.bearingBA === null ? t('unavailable') : number(result.bearingBA)],
    ['midLatitude', result.midpoint ? number(result.midpoint.latitude) : t('unavailable')],
    ['midLongitude', result.midpoint ? number(result.midpoint.longitude) : t('unavailable')],
  ] : [];
  const summary = result ? [
    ...COORDINATE_FIELDS.map(field => `${t(field)}: ${inputs[field].trim()}`),
    ...rows.map(([key, value]) => `${t(key)}: ${value}`), t('model'), t('degenerate'),
  ].join('\n') : '';
  return <Workbench toolId="coordinate-distance-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          {(['A', 'B'] as const).map(point => <fieldset key={point} className="min-w-0 space-y-3 rounded-md border p-3">
            <legend className="px-1 text-sm font-medium">{t(`point${point}`)}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {COORDINATE_FIELDS.filter(field => field.endsWith(point)).map(field => <Field key={field} label={t(field)} htmlFor={`distance-${field}`}>
                <Input id={`distance-${field}`} ref={node => { refs.current[field] = node; }} value={inputs[field]} dir="ltr"
                  inputMode="decimal" autoComplete="off" spellCheck={false} className="font-mono"
                  onChange={event => { setInputs({ ...inputs, [field]: event.target.value }); reset(); }}
                  aria-invalid={error?.field === field} aria-describedby={`distance-hint${error?.field === field ? ' distance-error' : ''}`}
                  onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
              </Field>)}
            </div>
          </fieldset>)}
          <p id="distance-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <div id="distance-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInputs({ latitudeA: '51.5074', longitudeA: '-0.1278', latitudeB: '40.7128', longitudeB: '-74.0060' }); reset(); focus(); }}>{w('example')}</Button>
            <Button type="button" variant="outline" onClick={() => { setInputs({ latitudeA: inputs.latitudeB, longitudeA: inputs.longitudeB, latitudeB: inputs.latitudeA, longitudeB: inputs.longitudeA }); reset(); focus(); }}>{t('swap')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setInputs({ ...empty }); reset(); focus(); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('model')}</p>
        <p className="text-sm text-muted-foreground">{t('degenerate')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <dl className="grid gap-3 sm:grid-cols-2">{rows.map(([key, value]) => <div key={key} className="min-w-0 rounded-md border p-3">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd className="mt-1 break-words font-mono text-base" data-testid={`distance-${key}`}><bdi>{value}</bdi></dd>
            </div>)}</dl>
            <details className="rounded-md border p-3">
              <summary className="cursor-pointer text-sm font-medium">{t('summary')}</summary>
              <div className="mt-3 [&_textarea]:min-h-32 [&_textarea]:max-h-80"><Output key={summary} value={summary} filename="coordinate-distance.txt" label={t('summary')} /></div>
            </details>
          </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}
        </div>
      </Panel>
    </div>
  </Workbench>;
}
