import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useLocale, useTranslations } from '@/i18n/compat'
import { testXPath, xpathExample, xpathLimits } from '@/lib/xpath-tester'
import { ErrorMessage, Field, Output, Panel, Workbench } from './workbench'

const id = 'xpath-tester'
const initialInput = { xml: '', expression: '', namespaces: '' }
// Keep the editable area clear of the cat docked at the physical right edge.
const panelSpacing = 'max-sm:*:pl-3 max-md:*:pr-8'
type FieldName = keyof typeof initialInput

export default function XPathTester() {
  const t = useTranslations('xpathTester')
  const w = useTranslations('workbench')
  const number = new Intl.NumberFormat(useLocale())
  const [input, setInput] = useState(initialInput)
  const [result, setResult] = useState<ReturnType<typeof testXPath>>()
  const xml = useRef<HTMLTextAreaElement>(null)
  const expression = useRef<HTMLInputElement>(null)
  const namespaces = useRef<HTMLTextAreaElement>(null)
  const fields = { xml, expression, namespaces }
  const error = result?.ok === false ? result : undefined
  const report = result?.ok ? result.report : undefined
  const shortened = report?.type === 'string' ? report.truncated
    : report?.type === 'nodes' && report.nodes.some(node => node.truncated)
  const limits = {
    xmlLimit: number.format(xpathLimits.xml),
    expressionLimit: number.format(xpathLimits.expression),
    namespaceLimit: number.format(xpathLimits.namespaces),
  }

  function update(next: typeof input) {
    setInput(next)
    setResult(undefined)
  }

  function reset(next: typeof input) {
    update(next)
    xml.current?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = testXPath(input)
    setResult(next)
    if (!next.ok) fields[next.field].current?.focus()
  }

  function fieldProps(field: FieldName) {
    const fieldId = `${id}-${field}`
    return {
      id: fieldId,
      dir: 'ltr',
      spellCheck: false,
      autoCapitalize: 'off',
      value: input[field],
      'aria-invalid': error?.field === field || undefined,
      'aria-describedby': `${fieldId}-hint${error?.field === field ? ` ${fieldId}-error` : ''}`,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ ...input, [field]: event.currentTarget.value }),
    }
  }

  function help(field: FieldName) {
    return (
      <>
        <p id={`${id}-${field}-hint`} className="text-sm text-muted-foreground">{t(`${field}Hint`, limits)}</p>
        {error?.field === field && (
          <div id={`${id}-${field}-error`}>
            <ErrorMessage>{t(`errors.${error.code}`, { ...limits, line: number.format(error.line ?? 0) })}</ErrorMessage>
          </div>
        )}
      </>
    )
  }

  return (
    <Workbench toolId={id}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w('input')} className={panelSpacing}>
          <form noValidate onSubmit={submit} className="space-y-4">
            <Field label={t('xml')} htmlFor={`${id}-xml`}>
              <Textarea {...fieldProps('xml')} ref={xml} required wrap="off" className="h-40 field-sizing-fixed font-mono" />
              {help('xml')}
            </Field>
            <Field label={t('expression')} htmlFor={`${id}-expression`}>
              <Input {...fieldProps('expression')} ref={expression} required className="font-mono" />
              {help('expression')}
            </Field>
            <Field label={t('namespaces')} htmlFor={`${id}-namespaces`}>
              <Textarea {...fieldProps('namespaces')} ref={namespaces} wrap="off" className="h-16 field-sizing-fixed font-mono" />
              {help('namespaces')}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t('run')}</Button>
              <Button type="button" variant="outline" onClick={() => reset(xpathExample)}>{w('example')}</Button>
              <Button type="button" variant="ghost" onClick={() => reset(initialInput)}>{w('clear')}</Button>
            </div>
          </form>
        </Panel>
        <Panel title={w('result')} className={panelSpacing}>
          <p role="status" className="text-sm text-muted-foreground">
            {report?.type === 'nodes' ? t('nodeCount', { count: number.format(report.count) })
              : report ? t('scalarType', { type: t(`types.${report.type}`) }) : t('waiting')}
          </p>
          {report?.type === 'nodes' && report.count > report.nodes.length && (
            <p className="text-sm text-muted-foreground">{t('nodeLimit', { limit: number.format(xpathLimits.nodes) })}</p>
          )}
          {shortened && <p className="text-sm text-muted-foreground">{t('valueLimit', { limit: number.format(xpathLimits.value) })}</p>}
          {report && (
            <Output value={JSON.stringify(report, null, 2)} filename="xpath-result.json"
              label={t('report')} mimeType="application/json" fixedHeight
              textareaClassName="h-52 min-h-52" />
          )}
        </Panel>
      </div>
    </Workbench>
  )
}
