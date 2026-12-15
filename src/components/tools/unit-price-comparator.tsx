import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale, useTranslations } from '@/i18n/compat'
import {
  compareUnitPrices, maxUnitPriceOffers, unitPriceBases,
  type UnitPriceBasis, type UnitPriceField, type UnitPriceOffer,
} from '@/lib/unit-price-comparator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'unit-price-comparator'
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'
const basisOptions = Object.keys(unitPriceBases) as UnitPriceBasis[]
type Offer = UnitPriceOffer & { key: number }
type Result = ReturnType<typeof compareUnitPrices>

function blankOffer(key: number, unit: Offer['unit'] = 'g'): Offer {
  return { key, price: '', quantity: '', unit, packs: '1' }
}

function localizePrice(value: string, format: Intl.NumberFormat) {
  const [integer, fraction] = value.split('.')
  const whole = format.format(BigInt(integer))
  if (!fraction) return whole
  const decimal = format.formatToParts(1.1).find(part => part.type === 'decimal')?.value ?? '.'
  return whole + decimal + Array.from(fraction, digit => format.format(Number(digit))).join('')
}

export function UnitPriceComparator() {
  const t = useTranslations('unitPrice')
  const w = useTranslations('workbench')
  const format = new Intl.NumberFormat(useLocale(), { maximumFractionDigits: 6 })
  const [basis, setBasis] = useState<UnitPriceBasis>('per100g')
  const [offers, setOffers] = useState<Offer[]>(() => [blankOffer(1), blankOffer(2)])
  const [result, setResult] = useState<Result>()
  const basisControl = useRef<HTMLSelectElement>(null)
  const addControl = useRef<HTMLButtonElement>(null)
  const newOffer = useRef<number>(null)
  const nextKey = useRef(3)
  const units = unitPriceBases[basis].units
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  let summary = t('empty')
  if (report) {
    summary = report.lowestOffers.length > 1
      ? t('tie', { number: format.format(report.lowestOffers.length) })
      : t('winner', { number: format.format(report.lowestOffers[0]) })
  }

  function changeBasis(next: UnitPriceBasis) {
    const nextUnits = unitPriceBases[next].units
    if (nextUnits !== units) {
      setOffers(current => current.map(offer => ({ ...offer, quantity: '', unit: nextUnits[0] })))
    }
    setBasis(next)
    setResult(undefined)
  }

  function changeOffer(key: number, update: Partial<UnitPriceOffer>) {
    setOffers(current => current.map(offer => offer.key === key ? { ...offer, ...update } : offer))
    setResult(undefined)
  }

  function addOffer() {
    const key = nextKey.current++
    newOffer.current = key
    setOffers(current => [...current, blankOffer(key, units[0])])
    setResult(undefined)
  }

  function removeOffer(key: number) {
    setOffers(current => current.filter(offer => offer.key !== key))
    setResult(undefined)
    if (addControl.current?.disabled) basisControl.current?.focus()
    else addControl.current?.focus()
  }

  function reset(example: boolean) {
    setBasis('per100g')
    setOffers(example ? [
      { key: 1, price: '3.60', quantity: '500', unit: 'g', packs: '1' },
      { key: 2, price: '6.20', quantity: '0.5', unit: 'kg', packs: '2' },
      { key: 3, price: '5.90', quantity: '2', unit: 'lb', packs: '1' },
    ] : [blankOffer(1), blankOffer(2)])
    nextKey.current = 4
    setResult(undefined)
    basisControl.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const comparison = compareUnitPrices(basis, offers)
    setResult(comparison)
    if (!comparison.ok && 'index' in comparison) {
      const fieldId = `unit-price-${offers[comparison.index].key}-${comparison.error}`
      const field = event.currentTarget.elements.namedItem(fieldId)
      if (field instanceof HTMLElement) field.focus()
    }
  }

  function errorMessage() {
    if (!error) return
    if (error.error === 'quantity' && basis === 'perItem') return t('errors.itemQuantity')
    return t(`errors.${error.error}`)
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')}>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('basis')} htmlFor="unit-price-basis">
              <select ref={basisControl} id="unit-price-basis" value={basis} className={selectClass}
                onChange={event => changeBasis(event.target.value as UnitPriceBasis)}>
                {basisOptions.map(value => <option key={value} value={value}>{t(`bases.${value}`)}</option>)}
              </select>
            </Field>
            <p id="unit-price-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
            {offers.map((offer, index) => {
              const label = t('offer', { number: format.format(index + 1) })
              function fieldAttributes(name: UnitPriceField) {
                const invalid = error && 'index' in error && error.index === index && error.error === name
                const hint = name === 'price' || name === 'quantity' ? 'unit-price-hint' : ''
                return {
                  id: `unit-price-${offer.key}-${name}`,
                  'aria-invalid': !!invalid,
                  'aria-describedby': [invalid ? 'unit-price-error' : '', hint].filter(Boolean).join(' ') || undefined,
                }
              }

              return (
                <fieldset key={offer.key} className="min-w-0 space-y-2 rounded-md border p-3">
                  <legend className="px-1 text-sm font-semibold">{label}</legend>
                  <div className="grid grid-cols-2 items-end gap-3">
                    {(['price', 'quantity', 'packs'] as const).map(name => {
                      const field = fieldAttributes(name)
                      return (
                        <Field key={name} label={t(name)} htmlFor={field.id}>
                          <Input {...field} dir="ltr" inputMode={name === 'packs' || (name === 'quantity' && basis === 'perItem') ? 'numeric' : 'decimal'}
                            value={offer[name]} autoComplete="off" onChange={event => changeOffer(offer.key, { [name]: event.target.value })}
                            ref={element => {
                              if (name === 'price' && element && newOffer.current === offer.key) {
                                newOffer.current = null
                                element.focus()
                              }
                            }} />
                        </Field>
                      )
                    })}
                    {units.length > 1 && (
                      <div className="col-span-2 min-[360px]:col-span-1">
                        <Field label={t('unit')} htmlFor={fieldAttributes('unit').id}>
                          <select {...fieldAttributes('unit')} value={offer.unit} className={selectClass}
                            onChange={event => changeOffer(offer.key, { unit: event.target.value as Offer['unit'] })}>
                            {units.map(unit => <option key={unit} value={unit}>{t(`units.${unit}`)}</option>)}
                          </select>
                        </Field>
                      </div>
                    )}
                  </div>
                  {error && 'index' in error && error.index === index && (
                    <div id="unit-price-error"><ErrorMessage>{errorMessage()}</ErrorMessage></div>
                  )}
                  {offers.length > 2 && (
                    <Button type="button" variant="ghost" className="h-auto min-h-9 whitespace-normal"
                      aria-label={t('removeOffer', { number: format.format(index + 1) })}
                      onClick={() => removeOffer(offer.key)}>{t('remove')}</Button>
                  )}
                </fieldset>
              )
            })}
            {error?.error === 'offerCount' && <ErrorMessage>{errorMessage()}</ErrorMessage>}
            <Button ref={addControl} type="button" variant="outline" onClick={addOffer}
              disabled={offers.length === maxUnitPriceOffers}>{t('add')}</Button>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('compare')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(true)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(false)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')}>
          <p role="status" className="text-sm font-medium">{summary}</p>
          {report && (
            <>
              <div className="overflow-hidden rounded-md border">
                <table className="w-full table-fixed text-sm">
                  <caption className="p-2 text-start font-medium">{t(`bases.${report.basis}`)}</caption>
                  <thead className="bg-muted/50">
                    <tr>
                      <th scope="col" className="wrap-anywhere p-2 text-start">{t('option')}</th>
                      <th scope="col" className="wrap-anywhere p-2 text-end">{t('unitPrice')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.offers.map(row => (
                      <tr key={row.offer} className="border-t">
                        <th scope="row" className="wrap-anywhere p-2 text-start font-medium">
                          {t('offer', { number: format.format(row.offer) })}
                          {report.lowestOffers.includes(row.offer) &&
                            <span className="block text-xs text-muted-foreground">{t('lowest')}</span>}
                        </th>
                        <td className="wrap-anywhere p-2 text-end tabular-nums">
                          <bdi dir="ltr">{row.belowDisplayPrecision ? `< ${format.format(0.000001)}`
                            : localizePrice(row.unitPrice, format)}</bdi>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Output label={t('report')} value={JSON.stringify(report, null, 2)}
                filename="unit-price-comparison.json" mimeType="application/json" fixedHeight />
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
