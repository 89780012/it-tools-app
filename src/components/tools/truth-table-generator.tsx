import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from '@/i18n/compat';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Workbench, Panel, Field, ErrorMessage, Output } from './workbench';
import { generateTruthTable, truthTableCsv, TruthTableError, type TruthTable } from '@/lib/truth-table';

function SyntaxHelp({ value }: { value: string }) {
  // Keep technical syntax readable inside RTL prose, including arrow direction.
  return value.split(/(<->|->|&&|\|\||[!&^|]|true|false|UTF-16|ASCII)/g).map((part, index) => index % 2 ? <bdi dir="ltr" key={index}>{part}</bdi> : part);
}

export function TruthTableGenerator() {
  const t = useTranslations('truthTable'), w = useTranslations('workbench');
  const [input, setInput] = useState(''), [result, setResult] = useState<TruthTable>();
  const [error, setError] = useState<TruthTableError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const reset = () => { setResult(undefined); setError(undefined); };
  function run(event: FormEvent) {
    event.preventDefault();
    try { setResult(generateTruthTable(input)); setError(undefined); }
    catch (caught) {
      if (!(caught instanceof TruthTableError)) throw caught;
      reset(); setError(caught); inputRef.current?.focus();
    }
  }
  return <Workbench toolId="truth-table-generator">
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title={w('input')}>
        <form onSubmit={run} className="space-y-4">
          <Field htmlFor="truth-expression" label={t('expression')}><Textarea id="truth-expression" ref={inputRef} dir="ltr" value={input} className="min-h-24 max-h-64 font-mono" autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby="truth-hint truth-error" onChange={event => { setInput(event.target.value); reset(); }} /></Field>
          <p id="truth-hint" className="text-sm text-muted-foreground"><SyntaxHelp value={t('hint')} /></p>
          <div id="truth-error"><ErrorMessage>{error ? t(`errors.${error.code}`, { position: error.position }) : null}</ErrorMessage></div>
          <div className="flex flex-wrap gap-2"><Button type="submit">{t('run')}</Button><Button type="button" variant="outline" onClick={() => { setInput('(A -> B) <-> (!B -> !A)'); reset(); inputRef.current?.focus(); }}>{w('example')}</Button><Button type="button" variant="ghost" onClick={() => { setInput(''); reset(); inputRef.current?.focus(); }}>{w('clear')}</Button></div>
        </form>
        <p className="text-sm text-muted-foreground"><SyntaxHelp value={t('operators')} /></p>
        <p className="text-sm text-muted-foreground"><SyntaxHelp value={t('precedence')} /></p>
        <p className="text-sm text-muted-foreground"><SyntaxHelp value={t('limits')} /></p>
      </Panel>
      <Panel title={w('result')}><div aria-live="polite" className="space-y-4">{result ? <>
        <p data-testid="truth-classification" className="rounded-md border bg-muted/40 p-3 font-medium">{t(result.classification)}</p>
        <p className="text-sm">{t('satisfying')}{' '}<bdi dir="ltr" data-testid="truth-counts">{result.trueCount} / {result.rows.length}</bdi></p>
        <div role="region" aria-label={t('table')} tabIndex={0} dir="ltr" className="max-h-96 overflow-auto rounded-md border focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full text-center text-sm" data-testid="truth-table">
            <caption className="sr-only">{t('table')}</caption>
            <thead className="sticky top-0 bg-muted"><tr>{result.variables.map(name => <th scope="col" className="px-4 py-2 font-mono" key={name}>{name}</th>)}<th scope="col" className="px-4 py-2">{t('value')}</th></tr></thead>
            <tbody>{result.rows.map((row, index) => <tr key={index} className="border-t odd:bg-muted/30">{row.values.map((value, bit) => <td key={bit} className="px-4 py-2">{value ? '1' : '0'}</td>)}<td className="px-4 py-2 font-semibold">{row.result ? '1' : '0'}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-muted-foreground">{t('legend')}</p>
        <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">{t('csv')}</summary><div className="mt-3 [&_textarea]:max-h-64"><Output key={input} value={truthTableCsv(result, t('value'))} filename="truth-table.csv" label={t('csv')} /></div></details>
      </> : <p className="text-sm text-muted-foreground">{t('empty')}</p>}</div></Panel>
    </div>
  </Workbench>;
}
