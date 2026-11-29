import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Workbench, Panel, Field, Output, ErrorMessage } from './workbench';
import { decodeGeohash, encodeGeohash, geohashGeoJSON, geohashDecimal, GeohashError, type GeohashCell, type GeohashField } from '@/lib/geohash';

export function GeohashConverter() {
  const t = useTranslations('geohash'), w = useTranslations('workbench');
  const [mode, setMode] = useState('encode');
  const [values, setValues] = useState({ latitude: '', longitude: '', precision: '9', hash: '' });
  const [result, setResult] = useState<GeohashCell>(), [error, setError] = useState<GeohashError>();
  const refs = useRef<Partial<Record<GeohashField, HTMLInputElement | null>>>({});
  const reset = () => { setResult(undefined); setError(undefined); };
  const focus = (field: GeohashField) => refs.current[field]?.focus();
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(mode === 'encode' ? encodeGeohash(values.latitude, values.longitude, values.precision) : decodeGeohash(values.hash));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof GeohashError)) throw caught;
      setResult(undefined); setError(caught); focus(caught.field);
    }
  }
  const fields: GeohashField[] = mode === 'encode' ? ['latitude', 'longitude', 'precision'] : ['hash'];
  return <Workbench toolId="geohash-converter">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field label={t('mode')} htmlFor="geohash-mode">
            <select id="geohash-mode" value={mode} onChange={event => { setMode(event.target.value); reset(); }} className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm">
              <option value="encode">{t('encode')}</option><option value="decode">{t('decode')}</option>
            </select>
          </Field>
          {fields.map(field => <Field key={field} label={t(field)} htmlFor={`geohash-${field}`}>
            <Input id={`geohash-${field}`} ref={element => { refs.current[field] = element; }} dir="ltr" className="font-mono"
              autoComplete="off" autoCapitalize="off" spellCheck={false} inputMode={field === 'precision' ? 'numeric' : 'text'}
              value={values[field]} onChange={event => { setValues({ ...values, [field]: event.target.value }); reset(); }}
              aria-invalid={error?.field === field} aria-describedby={`geohash-hint${error?.field === field ? ' geohash-error' : ''}`}
              onKeyDown={event => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
          </Field>)}
          <p id="geohash-hint" className="text-sm text-muted-foreground">{t(mode === 'encode' ? 'encodeHint' : 'decodeHint')}</p>
          <div id="geohash-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setValues({ latitude: '42.6', longitude: '-5.6', precision: '5', hash: 'ezs42' }); reset(); focus(mode === 'encode' ? 'latitude' : 'hash'); }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setValues({ latitude: '', longitude: '', precision: '', hash: '' }); reset(); focus(mode === 'encode' ? 'latitude' : 'hash'); }}>{w('clear')}</Button>
          </div>
        </form>
        <p className="text-sm text-muted-foreground">{t('scope')}</p>
        <p className="text-sm text-muted-foreground">{t('boundaryHelp')}</p>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite" className="space-y-4">
          {result ? <>
            <div className="[&_textarea]:min-h-20"><Output key={result.hash} value={result.hash} label={t('hash')} filename="geohash.txt" /></div>
            <p className="text-sm text-muted-foreground">{t('centerHelp')}</p>
            <dl className="space-y-2 text-sm" data-testid="geohash-properties">
              {(['latitude', 'longitude', 'south', 'north', 'west', 'east', 'height', 'width'] as const).map(key =>
                <div key={key} className="grid gap-1 border-b pb-2 sm:grid-cols-2"><dt className="font-medium">{t(key === 'latitude' || key === 'longitude' ? `center${key === 'latitude' ? 'Latitude' : 'Longitude'}` : key)}</dt><dd dir="ltr" className="break-all font-mono" data-testid={`cell-${key}`}>{geohashDecimal(result[key])}</dd></div>)}
            </dl>
          </> : <p className="text-sm text-muted-foreground">{t('emptyResult')}</p>}
        </div>
        {result && <details key={result.hash} className="space-y-3 rounded-md border p-3 [&_textarea]:max-h-80 [&_textarea]:overflow-auto">
          <summary className="cursor-pointer text-sm font-medium">{t('geojson')}</summary>
          <p className="text-sm text-muted-foreground">{t('geojsonHelp')}</p>
          <Output value={geohashGeoJSON(result)} label={t('geojson')} filename="geohash-cell.geojson" />
        </details>}
      </Panel>
    </div>
  </Workbench>;
}
