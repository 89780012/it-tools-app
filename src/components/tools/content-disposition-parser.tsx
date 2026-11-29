import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Workbench, Panel, Field, ErrorMessage, Output } from "./workbench";
import {
  parseContentDisposition,
  DispositionError,
  DISPOSITION_EXAMPLE,
  type DispositionResult,
} from "@/lib/content-disposition";

export function ContentDispositionParser() {
  const t = useTranslations("contentDisposition"),
    w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<DispositionResult>();
  const [error, setError] = useState<DispositionError>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function reset() {
    setResult(undefined);
    setError(undefined);
  }
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(parseContentDisposition(input));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof DispositionError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  const output = result ? JSON.stringify(result, null, 2) : "";
  return (
    <Workbench toolId="content-disposition-parser">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={run} className="space-y-4">
            <Field label={t("input")} htmlFor="disposition-input">
              <Textarea
                id="disposition-input"
                ref={inputRef}
                dir="ltr"
                spellCheck={false}
                className="min-h-40 font-mono text-sm"
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  reset();
                }}
                aria-invalid={!!error}
                aria-describedby={`disposition-hint${error ? " disposition-error" : ""}`}
                onKeyDown={(event) => {
                  if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key === "Enter"
                  ) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <p
                id="disposition-hint"
                className="text-sm text-muted-foreground"
              >
                {t("hint")}
              </p>
            </Field>
            <div id="disposition-error">
              <ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("run")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(DISPOSITION_EXAMPLE);
                  reset();
                  inputRef.current?.focus();
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setInput("");
                  reset();
                  inputRef.current?.focus();
                }}
              >
                {w("clear")}
              </Button>
            </div>
          </form>
          <p className="text-sm text-muted-foreground">{t("rules")}</p>
          <p className="text-sm text-muted-foreground">{t("scope")}</p>
        </Panel>
        <Panel title={w("result")}>
          <div aria-live="polite" className="space-y-4">
            {result ? (
              <>
                <dl className="space-y-3 rounded-md bg-muted/50 p-4">
                  {(
                    [
                      "disposition",
                      "filename",
                      "filenameSource",
                      "charset",
                      "language",
                    ] as const
                  ).map((key) => (
                    <div key={key}>
                      <dt className="text-sm text-muted-foreground">
                        {t(key)}
                      </dt>
                      <dd
                        data-testid={`disposition-${key}`}
                        className="break-all font-mono text-sm"
                      >
                        <bdi dir="ltr">
                          {result[key] === null
                            ? t("absent")
                            : result[key] === ""
                              ? t("emptyValue")
                              : result[key]}
                        </bdi>
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm text-muted-foreground">
                  {t("filenameHelp")}
                </p>
                <Output
                  key={output}
                  value={output}
                  filename="content-disposition.json"
                  label={t("output")}
                />
                <p className="text-sm text-muted-foreground">{t("jsonHelp")}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("emptyResult")}
              </p>
            )}
          </div>
        </Panel>
      </div>
    </Workbench>
  );
}
