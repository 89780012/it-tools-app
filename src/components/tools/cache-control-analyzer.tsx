import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";
import {
  analyzeCacheControl,
  CacheControlError,
  CACHE_CONTROL_EXAMPLE,
  type CacheControlResult,
} from "@/lib/cache-control";

export function CacheControlAnalyzer() {
  const t = useTranslations("cacheControl");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<CacheControlResult>();
  const [error, setError] = useState<CacheControlError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function reset() {
    setResult(undefined);
    setError(undefined);
  }
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(analyzeCacheControl(input));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof CacheControlError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  const lifetime = (value: string | null) =>
    value === null
      ? t("unspecified")
      : value === "ambiguous"
        ? t("ambiguous")
        : t("secondsValue", { value });
  return (
    <Workbench toolId="cache-control-analyzer">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form className="space-y-4" onSubmit={run}>
            <Field label={t("data")} htmlFor="cache-control-input">
              <Textarea
                id="cache-control-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-40 max-h-80 font-mono text-sm"
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  reset();
                }}
                aria-invalid={!!error}
                aria-describedby={`cache-control-hint${error ? " cache-control-error" : ""}`}
              />
            </Field>
            <p
              id="cache-control-hint"
              className="text-xs text-muted-foreground"
            >
              {t("hint")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("run")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(CACHE_CONTROL_EXAMPLE);
                  reset();
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput("");
                  reset();
                  inputRef.current?.focus();
                }}
              >
                {w("clear")}
              </Button>
            </div>
            <div id="cache-control-error">
              <ErrorMessage>
                {error &&
                  t(`errors.${error.code}`, { position: error.position })}
              </ErrorMessage>
            </div>
          </form>
          <p className="text-sm text-muted-foreground">{t("scope")}</p>
          <p className="text-xs text-muted-foreground">{t("rules")}</p>
        </Panel>
        <Panel title={t("analysis")}>
          {result ? (
            <div className="space-y-4" key={input}>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="font-medium">{t("browser")}</dt>
                  <dd
                    className="[overflow-wrap:anywhere]"
                    data-testid="browser-lifetime"
                  >
                    {lifetime(result.browser)}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium">{t("shared")}</dt>
                  <dd
                    className="[overflow-wrap:anywhere]"
                    data-testid="shared-lifetime"
                  >
                    {lifetime(result.shared)}
                  </dd>
                </div>
              </dl>
              <div className="space-y-2">
                <h2 className="text-sm font-medium">{t("normalized")}</h2>
                <pre
                  dir="ltr"
                  className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap [overflow-wrap:anywhere]"
                  tabIndex={0}
                  role="region"
                  aria-label={t("normalized")}
                  data-testid="normalized-header"
                >
                  {result.normalized}
                </pre>
              </div>
              {result.notes.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-medium">{t("notesTitle")}</h2>
                  <ul className="list-disc space-y-2 ps-5 text-sm [overflow-wrap:anywhere]">
                    {result.notes.map((note) => (
                      <li key={note.code}>
                        {t(`notes.${note.code}`, { names: note.names ?? "" })}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="[&_textarea]:max-h-96">
                <Output
                  label={t("output")}
                  filename="cache-control.json"
                  value={JSON.stringify(
                    {
                      normalized: result.normalized,
                      directives: result.directives,
                      declaredLifetimeSeconds: {
                        browser: result.browser,
                        shared: result.shared,
                      },
                    },
                    null,
                    2,
                  )}
                />
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("emptyResult")}</p>
          )}
        </Panel>
      </div>
    </Workbench>
  );
}
