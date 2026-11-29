import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";
import {
  processLuhn,
  LuhnError,
  LUHN_MAX_INPUT,
  LUHN_MAX_ROWS,
  LUHN_VALIDATE_EXAMPLE,
  LUHN_GENERATE_EXAMPLE,
  type LuhnMode,
  type LuhnRow,
} from "@/lib/luhn";

export function LuhnChecker() {
  const t = useTranslations("luhn");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<LuhnMode>("validate");
  const [rows, setRows] = useState<LuhnRow[]>();
  const [error, setError] = useState<LuhnError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function reset() {
    setRows(undefined);
    setError(undefined);
  }
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      setRows(processLuhn(input, mode));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof LuhnError)) throw caught;
      setRows(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  const output = rows
    ? [
        mode === "validate"
          ? [
              t("lineHeader"),
              t("numberHeader"),
              t("actualHeader"),
              t("expectedHeader"),
              t("statusHeader"),
            ]
          : [
              t("lineHeader"),
              t("numberHeader"),
              t("digitHeader"),
              t("completedHeader"),
            ],
        ...rows.map((row) =>
          mode === "validate"
            ? [
                row.line,
                row.digits,
                row.digits.at(-1),
                row.expected,
                t(row.valid ? "valid" : "invalid"),
              ]
            : [row.line, row.digits, row.expected, row.completed],
        ),
      ]
        .map((row) => row.join("\t"))
        .join("\n")
    : "";
  const valid = rows?.filter((row) => row.valid).length ?? 0;
  return (
    <Workbench toolId="luhn-checker">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={run} className="space-y-4">
            <Field label={t("mode")} htmlFor="luhn-mode">
              <select
                id="luhn-mode"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value as LuhnMode);
                  reset();
                }}
              >
                <option value="validate">{t("validate")}</option>
                <option value="generate">{t("generate")}</option>
              </select>
            </Field>
            <Field label={t("data")} htmlFor="luhn-input">
              <Textarea
                id="luhn-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-64 font-mono text-sm"
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  reset();
                }}
                aria-invalid={!!error}
                aria-describedby={`luhn-hint${error ? " luhn-error" : ""}`}
              />
              <p id="luhn-hint" className="text-sm text-muted-foreground">
                {t("hint", { limit: LUHN_MAX_INPUT, rows: LUHN_MAX_ROWS })}
              </p>
            </Field>
            <div id="luhn-error">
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
              <Button type="submit">{t("run")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(
                    mode === "validate"
                      ? LUHN_VALIDATE_EXAMPLE
                      : LUHN_GENERATE_EXAMPLE,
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
                  setMode("validate");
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
          <div
            aria-live="polite"
            className="space-y-4 [&_textarea]:whitespace-pre"
          >
            {rows ? (
              <>
                <p className="text-sm">
                  {mode === "validate"
                    ? t("checked", {
                        count: rows.length,
                        valid,
                        invalid: rows.length - valid,
                      })
                    : t("generated", { count: rows.length })}
                </p>
                <Output
                  key={output}
                  value={output}
                  label={t("output")}
                  filename="luhn-results.tsv"
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("emptyResult")}
              </p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{t("rules")}</p>
          <p className="text-sm text-muted-foreground">{t("scope")}</p>
        </Panel>
      </div>
    </Workbench>
  );
}
