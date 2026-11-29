import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  parseHttpHeaders,
  formatHttpHeaders,
  HttpHeadersError,
  HTTP_HEADERS_EXAMPLE,
  HTTP_HEADERS_MAX_INPUT,
  HTTP_HEADERS_MAX_FIELDS,
  type HeaderFormat,
  type ParsedHttpHeaders,
} from "@/lib/http-headers";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";

export function HttpHeaderParser() {
  const t = useTranslations("httpHeaders");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [format, setFormat] = useState<HeaderFormat>("ordered");
  const [result, setResult] = useState<ParsedHttpHeaders>();
  const [error, setError] = useState<HttpHeadersError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function reset() {
    setResult(undefined);
    setError(undefined);
  }
  function parse(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(parseHttpHeaders(input));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof HttpHeadersError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  return (
    <Workbench toolId="http-header-parser">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={parse} className="space-y-4">
            <Field label={t("data")} htmlFor="headers-input">
              <Textarea
                id="headers-input"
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
                aria-describedby={`headers-hint${error ? " headers-error" : ""}`}
              />
              <p id="headers-hint" className="text-sm text-muted-foreground">
                {t("hint", {
                  limit: HTTP_HEADERS_MAX_INPUT,
                  fields: HTTP_HEADERS_MAX_FIELDS,
                })}
              </p>
            </Field>
            <Field label={t("format")} htmlFor="headers-format">
              <select
                id="headers-format"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={format}
                onChange={(e) => setFormat(e.target.value as HeaderFormat)}
              >
                <option value="ordered">{t("ordered")}</option>
                <option value="grouped">{t("grouped")}</option>
              </select>
            </Field>
            <div id="headers-error">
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
              <Button type="submit">{t("parse")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(HTTP_HEADERS_EXAMPLE);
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
                  setFormat("ordered");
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
                  {t("count", {
                    count: result.headers.length,
                    unique: result.uniqueNames,
                  })}
                </p>
                <Output
                  key={`${format}-${input}`}
                  value={formatHttpHeaders(result, format)}
                  label={t("output")}
                  filename="headers.json"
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
