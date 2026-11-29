import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  convertIni,
  IniError,
  INI_EXAMPLE,
  INI_MAX_INPUT,
  INI_MAX_ENTRIES,
  type IniOperation,
} from "@/lib/ini";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";

export function IniJsonConverter() {
  const t = useTranslations("ini");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [operation, setOperation] = useState<IniOperation>("toJson");
  const [result, setResult] = useState<ReturnType<typeof convertIni>>();
  const [error, setError] = useState<IniError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function reset() {
    setResult(undefined);
    setError(undefined);
  }
  function convert(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(convertIni(input, operation));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof IniError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  return (
    <Workbench toolId="ini-json-converter">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={convert} className="space-y-4">
            <Field label={t("operation")} htmlFor="ini-operation">
              <select
                id="ini-operation"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={operation}
                onChange={(e) => {
                  setOperation(e.target.value as IniOperation);
                  reset();
                }}
              >
                <option value="toJson">INI → JSON</option>
                <option value="toIni">JSON → INI</option>
              </select>
            </Field>
            <Field label={t("data")} htmlFor="ini-input">
              <Textarea
                id="ini-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-72 font-mono text-sm"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  reset();
                }}
                aria-invalid={!!error}
                aria-describedby={`ini-hint${error ? " ini-error" : ""}`}
              />
              <p id="ini-hint" className="text-sm text-muted-foreground">
                {t("hint", { limit: INI_MAX_INPUT, entries: INI_MAX_ENTRIES })}
              </p>
            </Field>
            <div id="ini-error">
              <ErrorMessage>
                {error && (
                  <>
                    {error.line > 0 && `${t("line", { line: error.line })} `}
                    {t(error.code)}
                  </>
                )}
              </ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("convert")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(
                    operation === "toJson"
                      ? INI_EXAMPLE
                      : convertIni(INI_EXAMPLE, "toJson").output,
                  );
                  reset();
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setInput("");
                  setOperation("toJson");
                  reset();
                  inputRef.current?.focus();
                }}
              >
                {w("clear")}
              </Button>
            </div>
          </form>
        </Panel>
        <Panel title={w("result")}>
          <div aria-live="polite" className="space-y-4">
            {result ? (
              <>
                <p className="text-sm">
                  {t("count", { count: result.entries })}
                </p>
                <Output
                  key={`${operation}-${result.output}`}
                  value={result.output}
                  label={t("output")}
                  filename={
                    operation === "toJson" ? "config.json" : "config.ini"
                  }
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("emptyResult")}
              </p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t("rules")}</p>
          <p className="text-sm text-muted-foreground">{t("jsonRules")}</p>
        </Panel>
      </div>
    </Workbench>
  );
}
