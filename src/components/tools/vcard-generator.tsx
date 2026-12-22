import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useLocale, useTranslations } from '@/i18n/compat'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { emptyVCard, generateVCard, vcardFields, type VCardField, type VCardInput } from '@/lib/vcard-generator'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'vcard-generator'
const fieldTypes: Partial<Record<VCardField, string>> = { email: 'email', phone: 'tel', website: 'url' }
const fullWidth = new Set<VCardField>(['displayName', 'website', 'note'])

export default function VCardGenerator() {
  const t = useTranslations('vcardGenerator')
  const shared = useTranslations('workbench')
  const locale = useLocale()
  const [input, setInput] = useState(emptyVCard)
  const [result, setResult] = useState<ReturnType<typeof generateVCard>>()
  const displayNameRef = useRef<HTMLInputElement>(null)
  const error = result?.ok === false ? result.error : undefined
  const errorId = `${id}-error`
  const hintId = `${id}-hint`

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = generateVCard(input)
    setResult(next)
    if (!next.ok) {
      const field = event.currentTarget.elements.namedItem(next.error.field)
      if (field instanceof HTMLElement) field.focus()
    }
  }

  function loadExample() {
    const sample: VCardInput = {
      displayName: t('example.displayName'), givenName: t('example.givenName'), familyName: t('example.familyName'),
      organization: t('example.organization'), title: t('example.title'), note: t('example.note'),
      email: 'alex@example.com', phone: '+1 202-555-0142', website: 'https://example.com/team',
    }
    setInput(sample)
    setResult(generateVCard(sample))
    displayNameRef.current?.focus()
  }

  function clear() {
    setInput(emptyVCard)
    setResult(undefined)
    displayNameRef.current?.focus()
  }

  return (
    <Workbench toolId={id}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title={shared('input')}>
          <form onSubmit={submit} noValidate autoComplete="off" aria-describedby={hintId} className="@container space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={loadExample}>{shared('example')}</Button>
              <Button type="button" variant="outline" onClick={clear}>{shared('clear')}</Button>
            </div>
            <p id={hintId} className="text-sm text-muted-foreground">{t('hint')}</p>
            <div className="grid gap-3 @min-[25rem]:grid-cols-2">
              {vcardFields.map(field => {
                const fieldId = `${id}-field-${field}`
                const invalid = error?.field === field
                const type = fieldTypes[field]
                const props = {
                  id: fieldId,
                  name: field,
                  dir: type ? 'ltr' : 'auto',
                  'aria-invalid': invalid || undefined,
                  'aria-describedby': invalid ? errorId : undefined,
                  value: input[field],
                  onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                    const value = event.currentTarget.value
                    setInput(current => ({ ...current, [field]: value }))
                    setResult(undefined)
                  },
                }
                return (
                  <div key={field} className={fullWidth.has(field) ? 'col-span-full' : 'min-w-0'}>
                    <Field label={t(`fields.${field}`)} htmlFor={fieldId}>
                      {field === 'note' ? <Textarea {...props} rows={3} /> :
                        <Input {...props} type={type ?? 'text'} required={field === 'displayName'}
                          ref={field === 'displayName' ? displayNameRef : undefined} />}
                      {invalid && (
                        <div id={errorId}>
                          <ErrorMessage>{t(`errors.${error.code}`, error.code === 'length'
                            ? { limit: new Intl.NumberFormat(locale).format(error.limit) } : undefined)}</ErrorMessage>
                        </div>
                      )}
                    </Field>
                  </div>
                )
              })}
            </div>
            <Button type="submit">{t('generate')}</Button>
          </form>
        </Panel>
        <Panel title={shared('result')}>
          <p role="status" className={result?.ok ? 'sr-only' : 'text-sm text-muted-foreground'}>
            {result?.ok ? t('ready') : t('empty')}
          </p>
          {result?.ok && <Output value={result.value} label={t('output')}
            filename="contact.vcf" mimeType="text/vcard;charset=utf-8" fixedHeight />}
        </Panel>
      </div>
    </Workbench>
  )
}
