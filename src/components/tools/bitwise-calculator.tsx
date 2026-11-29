import { useRef, useState, type FormEvent } from 'react'
import { useTranslations } from '@/i18n/compat'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench'
import { bitWidths, bitOperations, calculateBitwise, BitwiseError, type BitOperation, type BitField } from '@/lib/bitwise'

export function BitwiseCalculator() {
  const t = useTranslations('bitwise'), w = useTranslations('workbench')
  const [a, setA] = useState(''), [b, setB] = useState(''), [shift, setShift] = useState('1')
  const [width, setWidth] = useState(32), [operation, setOperation] = useState<BitOperation>('and')
  const [result, setResult] = useState<ReturnType<typeof calculateBitwise>>()
  const [error, setError] = useState<BitwiseError>(), [format, setFormat] = useState('report')
  const refs = { a: useRef<HTMLInputElement>(null), b: useRef<HTMLInputElement>(null), shift: useRef<HTMLInputElement>(null) }
  const reset = () => { setResult(undefined); setError(undefined) }
  const binary = ['and', 'or', 'xor'].includes(operation), shifting = ['shl', 'shr', 'sar'].includes(operation)
  function run(event: FormEvent) {
    event.preventDefault()
    try { setResult(calculateBitwise(a, b, shift, width, operation)); setError(undefined) }
    catch (caught) {
      if (!(caught instanceof BitwiseError)) throw caught
      setResult(undefined); setError(caught); refs[caught.field].current?.focus()
    }
  }
  const report = result ? [
    `${t('width')}: ${result.width}`, `${t('operation')}: ${t(`operations.${result.operation}`)}`,
    `${t('a')}: ${result.a}`, ...(result.b === undefined ? [] : [`${t('b')}: ${result.b}`]),
    ...(result.shift === undefined ? [] : [`${t('shift')}: ${result.shift}`]),
    ...(['unsigned', 'signed', 'hex', 'binary'] as const).map(key => `${t(key)}: ${result[key]}`),
  ].join('\n') : ''
  const value = result ? format === 'report' ? report : result[format as 'unsigned' | 'signed' | 'hex' | 'binary'] : ''
  const input = (field: BitField, text: string, setter: (v: string) => void) => <Field label={t(field)} htmlFor={`bitwise-${field}`}><Input id={`bitwise-${field}`} ref={refs[field]} dir="ltr" autoComplete="off" spellCheck={false} value={text} aria-invalid={error?.field === field} aria-describedby={`bitwise-hint${error?.field === field ? ' bitwise-error' : ''}`} onChange={e => { setter(e.target.value); reset() }} /></Field>
  const selectStyle = 'h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm'
  return <Workbench toolId="bitwise-calculator">
    <div className="grid items-start gap-4 lg:grid-cols-2 [&_textarea]:field-sizing-fixed">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('width')} htmlFor="bitwise-width"><select id="bitwise-width" className={selectStyle} value={width} onChange={e => { setWidth(Number(e.target.value)); reset() }}>{bitWidths.map(size => <option key={size} value={size}>{t('bits', { count: size })}</option>)}</select></Field>
            <Field label={t('operation')} htmlFor="bitwise-operation"><select id="bitwise-operation" className={selectStyle} value={operation} onChange={e => { setOperation(e.target.value as BitOperation); reset() }}>{bitOperations.map(op => <option key={op} value={op}>{t(`operations.${op}`)}</option>)}</select></Field>
          </div>
          {input('a', a, setA)}
          {binary && input('b', b, setB)}
          {shifting && input('shift', shift, setShift)}
          <p id="bitwise-hint" className="text-sm text-muted-foreground">{t('hint')}</p>
          <p className="text-sm text-muted-foreground" data-testid="bitwise-range">{t('range', { min: `\u2066${-(1n << BigInt(width - 1))}\u2069`, max: `\u2066${(1n << BigInt(width)) - 1n}\u2069` })}</p>
          <div id="bitwise-error"><ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">{t('run')}</Button>
            <Button type="button" variant="outline" onClick={() => { setA('0xF0'); setB('0b10101010'); setShift('1'); setWidth(8); setOperation('xor'); reset(); refs.a.current?.focus() }}>{w('example')}</Button>
            <Button type="button" variant="ghost" onClick={() => { setA(''); setB(''); setShift('1'); setWidth(32); setOperation('and'); setFormat('report'); reset(); refs.a.current?.focus() }}>{w('clear')}</Button>
          </div>
        </form>
        <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">{t('helpTitle')}</summary><div className="mt-3 space-y-3 text-muted-foreground"><p>{t('help')}</p><p>{t('shifts')}</p><p>{t('limits')}</p></div></details>
      </Panel>
      <Panel title={w('result')}>
        <div aria-live="polite">{result ? <dl className="space-y-3">{(['unsigned', 'signed', 'hex', 'binary'] as const).map(key => <div key={key}><dt className="text-sm text-muted-foreground">{t(key)}</dt><dd data-testid={`bitwise-${key}`} dir="ltr" className="break-all font-mono text-sm [unicode-bidi:isolate]">{result[key]}</dd></div>)}</dl> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}</div>
        {result && <>
          <Field label={t('export')} htmlFor="bitwise-export"><select id="bitwise-export" className={selectStyle} value={format} onChange={e => setFormat(e.target.value)}>{['report', 'unsigned', 'signed', 'hex', 'binary'].map(key => <option key={key} value={key}>{t(key)}</option>)}</select></Field>
          <div className="[&_textarea]:min-h-32 [&_textarea]:max-h-64"><Output key={value} value={value} filename={format === 'report' ? 'bitwise-report.txt' : 'bitwise-result.txt'} label={t(format)} /></div>
        </>}
      </Panel>
    </div>
  </Workbench>
}
