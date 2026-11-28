import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  JsonFlattenError,
  transformJsonFlatten,
  FLATTEN_MAX_INPUT,
  FLATTEN_MAX_DEPTH,
  FLATTEN_MAX_PATH,
  FLATTEN_MAX_OUTPUT,
  type FlattenMode,
  type FlattenIndent,
} from "@/lib/json-flatten";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";

const example =
  '{"user":{"name":"Ada","active":false},"a/b":{"~key":9007199254740993},"items":[{"id":1},2],"empty":{}}';
const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm";
export function JsonFlatten() {
  const t = useTranslations("jsonFlatten");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<FlattenMode>("flatten");
  const [indent, setIndent] = useState<FlattenIndent>("2");
  const [result, setResult] =
    useState<ReturnType<typeof transformJsonFlatten>>();
  const [error, setError] = useState<JsonFlattenError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function invalidate() {
    setResult(undefined);
    setError(undefined);
  }
  function convert(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(transformJsonFlatten(input, mode, indent));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof JsonFlattenError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  return (
    <Workbench toolId="json-flatten">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form className="space-y-4" onSubmit={convert}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("operation")} htmlFor="flatten-mode">
                <select
                  id="flatten-mode"
                  className={selectClass}
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as FlattenMode);
                    invalidate();
                  }}
                >
                  <option value="flatten">{t("flatten")}</option>
                  <option value="unflatten">{t("unflatten")}</option>
                </select>
              </Field>
              <Field label={t("indent")} htmlFor="flatten-indent">
                <select
                  id="flatten-indent"
                  className={selectClass}
                  value={indent}
                  onChange={(e) => {
                    setIndent(e.target.value as FlattenIndent);
                    invalidate();
                  }}
                >
                  <option value="2">{t("two")}</option>
                  <option value="4">{t("four")}</option>
                  <option value="compact">{t("compact")}</option>
                </select>
              </Field>
            </div>
            <Field label={t("data")} htmlFor="flatten-input">
              <Textarea
                id="flatten-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-72 font-mono text-sm"
                value={input}
                aria-invalid={!!error}
                aria-describedby={`flatten-hint${error ? " flatten-error" : ""}`}
                onChange={(e) => {
                  setInput(e.target.value);
                  invalidate();
                }}
              />
              <p id="flatten-hint" className="text-sm text-muted-foreground">
                {t("hint", {
                  limit: FLATTEN_MAX_INPUT,
                  depth: FLATTEN_MAX_DEPTH,
                  path: FLATTEN_MAX_PATH,
                  output: FLATTEN_MAX_OUTPUT,
                })}
              </p>
            </Field>
            <div id="flatten-error">
              <ErrorMessage>
                {error &&
                  t(error.code, {
                    path: JSON.stringify(error.path),
                    limit: FLATTEN_MAX_INPUT,
                    depth: FLATTEN_MAX_DEPTH,
                    pathLimit: FLATTEN_MAX_PATH,
                    output: FLATTEN_MAX_OUTPUT,
                  })}
              </ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("convert")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(
                    mode === "flatten"
                      ? example
                      : transformJsonFlatten(example, "flatten").output,
                  );
                  invalidate();
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setInput("");
                  setMode("flatten");
                  setIndent("2");
                  invalidate();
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
                  {t("summary", { count: result.entries })}
                </p>
                <Output
                  key={`${mode}-${indent}-${result.output}`}
                  value={result.output}
                  label={t("output")}
                  filename={
                    mode === "flatten" ? "flattened.json" : "unflattened.json"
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
          <p className="text-sm text-muted-foreground">{t("mapRules")}</p>
        </Panel>
      </div>
    </Workbench>
  );
}
