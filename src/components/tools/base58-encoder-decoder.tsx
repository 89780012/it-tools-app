import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  convertBase58,
  MAX_BASE58_INPUT,
  MAX_BASE58_BYTES,
  Base58Error,
  type Base58Options,
} from "@/lib/base58";
import { ErrorMessage, Field, Output, Panel, Workbench } from "./workbench";

const defaults: Base58Options = {
  operation: "encode",
  representation: "text",
  alphabet: "bitcoin",
};
const selectClass = "h-10 w-full rounded-md border bg-background px-3 text-sm";
export function Base58Converter() {
  const t = useTranslations("base58");
  const w = useTranslations("workbench");
  const [input, setInput] = useState("");
  const [options, setOptions] = useState(defaults);
  const [result, setResult] = useState<ReturnType<typeof convertBase58>>();
  const [error, setError] = useState<Base58Error>();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  function invalidate() {
    setResult(undefined);
    setError(undefined);
  }
  function convert(event: FormEvent) {
    event.preventDefault();
    try {
      setResult(convertBase58(input, options));
      setError(undefined);
    } catch (caught) {
      if (!(caught instanceof Base58Error)) throw caught;
      setResult(undefined);
      setError(caught);
      inputRef.current?.focus();
    }
  }
  return (
    <Workbench toolId="base58-encoder-decoder">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form className="space-y-4" onSubmit={convert}>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t("operation")} htmlFor="b58-operation">
                <select
                  id="b58-operation"
                  className={selectClass}
                  value={options.operation}
                  onChange={(e) => {
                    setOptions({
                      ...options,
                      operation: e.target.value as Base58Options["operation"],
                    });
                    invalidate();
                  }}
                >
                  <option value="encode">{t("encode")}</option>
                  <option value="decode">{t("decode")}</option>
                </select>
              </Field>
              <Field label={t("representation")} htmlFor="b58-representation">
                <select
                  id="b58-representation"
                  className={selectClass}
                  value={options.representation}
                  onChange={(e) => {
                    setOptions({
                      ...options,
                      representation: e.target
                        .value as Base58Options["representation"],
                    });
                    invalidate();
                  }}
                >
                  <option value="text">{t("text")}</option>
                  <option value="hex">{t("hex")}</option>
                </select>
              </Field>
              <Field label={t("alphabet")} htmlFor="b58-alphabet">
                <select
                  id="b58-alphabet"
                  className={selectClass}
                  value={options.alphabet}
                  onChange={(e) => {
                    setOptions({
                      ...options,
                      alphabet: e.target.value as Base58Options["alphabet"],
                    });
                    invalidate();
                  }}
                >
                  <option value="bitcoin">Bitcoin</option>
                  <option value="flickr">Flickr</option>
                </select>
              </Field>
            </div>
            <p className="text-sm text-muted-foreground">
              {t("representationHint")}
            </p>
            <Field label={t("data")} htmlFor="b58-input">
              <Textarea
                id="b58-input"
                ref={inputRef}
                dir="auto"
                spellCheck={false}
                className="min-h-64 font-mono text-sm"
                value={input}
                aria-invalid={!!error}
                aria-describedby={`b58-hint${error ? " b58-error" : ""}`}
                onChange={(e) => {
                  setInput(e.target.value);
                  invalidate();
                }}
              />
              <p id="b58-hint" className="text-sm text-muted-foreground">
                {t("hint", {
                  limit: MAX_BASE58_INPUT,
                  bytes: MAX_BASE58_BYTES,
                })}
              </p>
            </Field>
            <div id="b58-error">
              <ErrorMessage>
                {error &&
                  t(error.code, {
                    limit: MAX_BASE58_INPUT,
                    bytes: MAX_BASE58_BYTES,
                    position: error.position,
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
                    options.operation === "decode"
                      ? convertBase58("Hello World!", {
                          ...options,
                          operation: "encode",
                          representation: "text",
                        }).output
                      : options.representation === "hex"
                        ? "00 00 48 65 6c 6c 6f 20 57 6f 72 6c 64 21"
                        : "Hello World!",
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
                  setOptions(defaults);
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
                <p className="text-sm" data-testid="b58-bytes">
                  {t("byteCount", { count: result.bytes })}
                </p>
                <Output
                  key={`${options.operation}-${options.representation}-${result.output}`}
                  allowEmpty
                  value={result.output}
                  label={t("output")}
                  filename={
                    options.operation === "encode"
                      ? "encoded.base58.txt"
                      : options.representation === "hex"
                        ? "decoded.hex.txt"
                        : "decoded.txt"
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
        </Panel>
      </div>
    </Workbench>
  );
}
