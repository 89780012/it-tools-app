import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Workbench, Panel, Field, ErrorMessage, Output } from "./workbench";
import {
  convertDuration,
  DurationError,
  type DurationMode,
  type DurationResult,
} from "@/lib/iso-duration";

export function IsoDurationConverter() {
  const t = useTranslations("isoDuration"),
    w = useTranslations("workbench");
  const [mode, setMode] = useState<DurationMode>("duration");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<DurationResult>();
  const [error, setError] = useState<DurationError>();
  const inputRef = useRef<HTMLInputElement>(null);
  const reset = () => {
    setResult(undefined);
    setError(undefined);
  };
  function run(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(convertDuration(input, mode));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof DurationError)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  const output = result ? JSON.stringify(result, null, 2) : "";
  return (
    <Workbench toolId="iso-duration-converter">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={run} className="space-y-4">
            <Field label={t("mode")} htmlFor="duration-mode">
              <select
                id="duration-mode"
                value={mode}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                onChange={(event) => {
                  setMode(event.target.value as DurationMode);
                  setInput("");
                  reset();
                }}
              >
                <option value="duration">{t("fromDuration")}</option>
                <option value="seconds">{t("fromSeconds")}</option>
              </select>
            </Field>
            <Field
              label={t(mode === "duration" ? "durationInput" : "secondsInput")}
              htmlFor="duration-input"
            >
              <Input
                id="duration-input"
                ref={inputRef}
                dir="ltr"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  reset();
                }}
                aria-invalid={!!error}
                aria-describedby={`duration-hint${error ? " duration-error" : ""}`}
              />
              <p id="duration-hint" className="text-sm text-muted-foreground">
                {t("hint")}
              </p>
            </Field>
            <div id="duration-error">
              <ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("run")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setInput(mode === "duration" ? "P2DT3H4M5.25S" : "183845.25");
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
                    ["duration", "totalSeconds", "totalMilliseconds"] as const
                  ).map((key) => (
                    <div key={key}>
                      <dt className="text-sm text-muted-foreground">
                        {t(key)}
                      </dt>
                      <dd
                        dir="ltr"
                        data-testid={`duration-${key}`}
                        className="break-all font-mono text-sm"
                      >
                        {result[key]}
                      </dd>
                    </div>
                  ))}
                </dl>
                <Output
                  key={output}
                  value={output}
                  label={t("output")}
                  filename="duration.json"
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
