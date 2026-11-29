import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Workbench, Panel, Field, ErrorMessage, Output } from "./workbench";
import {
  calculateCrc,
  crcTextBytes,
  crcHexBytes,
  CrcError,
  CRC_MAX_BYTES,
} from "@/lib/crc";

type Mode = "text" | "hex" | "file";
export function CrcCalculator() {
  const t = useTranslations("crc"),
    w = useTranslations("workbench");
  const [mode, setMode] = useState<Mode>("text"),
    [source, setSource] = useState("");
  const [file, setFile] = useState<File>(),
    [result, setResult] = useState<ReturnType<typeof calculateCrc>>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [format, setFormat] = useState("report");
  const inputRef = useRef<HTMLTextAreaElement>(null),
    fileRef = useRef<HTMLInputElement>(null),
    revision = useRef(0);
  useEffect(
    () => () => {
      revision.current++;
    },
    [],
  );
  function reset() {
    revision.current++;
    setResult(undefined);
    setError("");
    setBusy(false);
  }
  function focus() {
    (mode === "file" ? fileRef : inputRef).current?.focus();
  }
  async function run(event: FormEvent) {
    event.preventDefault();
    reset();
    const current = revision.current;
    setBusy(true);
    try {
      let bytes: Uint8Array;
      if (mode === "file") {
        if (!file) {
          setError("fileRequired");
          focus();
          return;
        }
        if (file.size > CRC_MAX_BYTES) throw new CrcError("size");
        try {
          bytes = new Uint8Array(await file.arrayBuffer());
        } catch {
          if (current === revision.current) {
            setError("read");
            focus();
          }
          return;
        }
      } else
        bytes = mode === "hex" ? crcHexBytes(source) : crcTextBytes(source);
      if (current === revision.current) setResult(calculateCrc(bytes));
    } catch (caught) {
      if (!(caught instanceof CrcError)) throw caught;
      if (current === revision.current) {
        setError(caught.code);
        focus();
      }
    } finally {
      if (current === revision.current) setBusy(false);
    }
  }
  const report = result
    ? [
        `${t("bytes")}: ${result.bytes}`,
        ...(["crc32", "crc32c"] as const).flatMap((key) => [
          "",
          key === "crc32" ? "CRC-32 (ISO-HDLC)" : "CRC-32C (Castagnoli)",
          ...(["hex", "decimal", "bigEndian", "littleEndian"] as const).map(
            (field) => `${t(field)}: ${result[key][field]}`,
          ),
        ]),
      ].join("\n")
    : "";
  const output = result
    ? format === "report"
      ? report
      : result[format as "crc32" | "crc32c"].hex
    : "";
  const selectStyle =
    "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
  return (
    <Workbench toolId="crc-calculator">
      <div className="grid items-start gap-4 lg:grid-cols-2 [&_textarea]:field-sizing-fixed">
        <Panel title={w("input")}>
          <form onSubmit={run} className="space-y-4" aria-busy={busy}>
            <Field label={t("mode")} htmlFor="crc-mode">
              <select
                id="crc-mode"
                className={selectStyle}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as Mode);
                  setSource("");
                  setFile(undefined);
                  reset();
                }}
              >
                {(["text", "hex", "file"] as const).map((value) => (
                  <option key={value} value={value}>
                    {t(`${value}Mode`)}
                  </option>
                ))}
              </select>
            </Field>
            {mode === "file" ? (
              <Field label={t("file")} htmlFor="crc-file">
                <Input
                  id="crc-file"
                  ref={fileRef}
                  type="file"
                  className="min-w-0"
                  aria-invalid={!!error}
                  aria-describedby="crc-hint crc-error"
                  onChange={(e) => {
                    setFile(e.target.files?.[0]);
                    reset();
                  }}
                />
              </Field>
            ) : (
              <Field
                label={t(mode === "hex" ? "hexInput" : "textInput")}
                htmlFor="crc-input"
              >
                <Textarea
                  id="crc-input"
                  ref={inputRef}
                  dir="ltr"
                  className="min-h-40 font-mono"
                  spellCheck={false}
                  value={source}
                  aria-invalid={!!error}
                  aria-describedby="crc-hint crc-error"
                  onChange={(e) => {
                    setSource(e.target.value);
                    reset();
                  }}
                />
              </Field>
            )}
            <p id="crc-hint" className="text-sm text-muted-foreground">
              {t(`${mode}Hint`)}
            </p>
            <div id="crc-error">
              <ErrorMessage>{error && t(`errors.${error}`)}</ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy}>
                {t(busy ? "working" : "run")}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  reset();
                  setFile(undefined);
                  if (mode === "hex") setSource("31 32 33 34 35 36 37 38 39");
                  else {
                    setMode("text");
                    setSource("123456789");
                  }
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  reset();
                  setSource("");
                  setFile(undefined);
                  setFormat("report");
                  if (fileRef.current) fileRef.current.value = "";
                  focus();
                }}
              >
                {w("clear")}
              </Button>
            </div>
          </form>
          <details className="rounded-md border p-3 text-sm">
            <summary className="cursor-pointer font-medium">
              {t("helpTitle")}
            </summary>
            <div className="mt-3 space-y-3 text-muted-foreground">
              <p>{t("help")}</p>
              <p>{t("parameters")}</p>
              <p dir="ltr" className="break-words font-mono text-xs">
                CRC-32: poly=0x04C11DB7; CRC-32C: poly=0x1EDC6F41; width=32;
                init=0xFFFFFFFF; refin=true; refout=true; xorout=0xFFFFFFFF
              </p>
              <p>{t("emptyHelp")}</p>
            </div>
          </details>
        </Panel>
        <Panel title={w("result")}>
          <div className="space-y-4" aria-live="polite" aria-busy={busy}>
            {result ? (
              <>
                <p>
                  {t("bytes")}:{" "}
                  <bdi dir="ltr" data-testid="crc-bytes" className="font-mono">
                    {result.bytes}
                  </bdi>
                </p>
                {(["crc32", "crc32c"] as const).map((key) => (
                  <div key={key} className="space-y-3 rounded-md border p-3">
                    <h2 dir="ltr" className="font-medium">
                      {key === "crc32"
                        ? "CRC-32 (ISO-HDLC)"
                        : "CRC-32C (Castagnoli)"}
                    </h2>
                    <dl className="grid gap-3 sm:grid-cols-2">
                      {(
                        ["hex", "decimal", "bigEndian", "littleEndian"] as const
                      ).map((field) => (
                        <div key={field}>
                          <dt className="text-xs text-muted-foreground">
                            {t(field)}
                          </dt>
                          <dd
                            dir="ltr"
                            data-testid={`${key}-${field}`}
                            className="break-all font-mono text-sm [unicode-bidi:isolate]"
                          >
                            {result[key][field]}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(busy ? "working" : "empty")}
              </p>
            )}
          </div>
          {result && (
            <>
              <Field label={t("export")} htmlFor="crc-export">
                <select
                  id="crc-export"
                  className={selectStyle}
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                >
                  <option value="report">{t("report")}</option>
                  <option value="crc32">CRC-32</option>
                  <option value="crc32c">CRC-32C</option>
                </select>
              </Field>
              <div className="[&_textarea]:min-h-32 [&_textarea]:max-h-64">
                <Output
                  key={output}
                  value={output}
                  label={
                    format === "report"
                      ? t("report")
                      : format === "crc32"
                        ? "CRC-32"
                        : "CRC-32C"
                  }
                  filename={
                    format === "report" ? "crc-report.txt" : `${format}.txt`
                  }
                />
              </div>
            </>
          )}
        </Panel>
      </div>
    </Workbench>
  );
}
