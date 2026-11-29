import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "@/i18n/compat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Workbench, Panel, Field, ErrorMessage, Output } from "./workbench";
import {
  calculateTransferTime,
  TransferTimeError,
  TRANSFER_SIZE_UNITS,
  TRANSFER_RATE_UNITS,
  type TransferSizeUnit,
  type TransferRateUnit,
} from "@/lib/transfer-time";

export function TransferTimeCalculator() {
  const t = useTranslations("transferTime"),
    w = useTranslations("workbench");
  const [size, setSize] = useState(""),
    [rate, setRate] = useState("100"),
    [efficiency, setEfficiency] = useState("100");
  const [sizeUnit, setSizeUnit] = useState<TransferSizeUnit>("MiB"),
    [rateUnit, setRateUnit] = useState<TransferRateUnit>("Mbps");
  const [result, setResult] =
    useState<ReturnType<typeof calculateTransferTime>>();
  const [error, setError] = useState<{ code: string; field: string }>();
  const sizeRef = useRef<HTMLInputElement>(null),
    rateRef = useRef<HTMLInputElement>(null),
    efficiencyRef = useRef<HTMLInputElement>(null);
  const refs = { size: sizeRef, rate: rateRef, efficiency: efficiencyRef };
  const reset = () => {
    setResult(undefined);
    setError(undefined);
  };
  function run(event: FormEvent) {
    event.preventDefault();
    reset();
    try {
      setResult(
        calculateTransferTime(size, sizeUnit, rate, rateUnit, efficiency),
      );
    } catch (caught) {
      if (!(caught instanceof TransferTimeError)) throw caught;
      setError(caught);
      refs[caught.field].current?.focus();
    }
  }
  const numberText = (value: { value: string; approximate: boolean }) =>
    `${value.approximate ? "≈ " : ""}${value.value}`;
  const duration = result ? t("duration", result.duration) : "";
  const report = result
    ? [
        `${t("size")}: ${size.trim()} ${sizeUnit}`,
        `${t("rate")}: ${rate.trim()} ${rateUnit}`,
        `${t("efficiency")}: ${efficiency.trim()}%`,
        `${t("durationTitle")}: ${duration}`,
        `${t("seconds")}: ${numberText(result.seconds)}`,
        `${t("exactSeconds")}: ${result.exactSeconds}`,
        `${t("effective")}: ${numberText(result.effectiveMbps)} Mbps`,
        "",
        t("roundingHelp"),
        t("scopeHelp"),
      ].join("\n")
    : "";
  const selectClass =
    "h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm";
  const fields = [
    { key: "size" as const, value: size, set: setSize },
    { key: "rate" as const, value: rate, set: setRate },
    { key: "efficiency" as const, value: efficiency, set: setEfficiency },
  ];
  return (
    <Workbench toolId="transfer-time-calculator">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={w("input")}>
          <form onSubmit={run} className="space-y-4">
            {fields.map((field) => (
              <div key={field.key} className="space-y-3">
                <Field label={t(field.key)} htmlFor={`transfer-${field.key}`}>
                  <Input
                    id={`transfer-${field.key}`}
                    ref={refs[field.key]}
                    dir="ltr"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    value={field.value}
                    aria-invalid={error?.field === field.key}
                    aria-describedby="transfer-hint transfer-error"
                    onChange={(event) => {
                      field.set(event.target.value);
                      reset();
                    }}
                  />
                </Field>
                {field.key !== "efficiency" && (
                  <Field
                    label={t(`${field.key}Unit`)}
                    htmlFor={`transfer-${field.key}-unit`}
                  >
                    <select
                      id={`transfer-${field.key}-unit`}
                      dir="ltr"
                      className={selectClass}
                      value={field.key === "size" ? sizeUnit : rateUnit}
                      onChange={(event) => {
                        if (field.key === "size")
                          setSizeUnit(event.target.value as TransferSizeUnit);
                        else
                          setRateUnit(event.target.value as TransferRateUnit);
                        reset();
                      }}
                    >
                      {(field.key === "size"
                        ? TRANSFER_SIZE_UNITS
                        : TRANSFER_RATE_UNITS
                      ).map((unit) => (
                        <option key={unit}>{unit}</option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            ))}
            <p id="transfer-hint" className="text-sm text-muted-foreground">
              {t("hint")}
            </p>
            <div id="transfer-error">
              <ErrorMessage>{error && t(`errors.${error.code}`)}</ErrorMessage>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit">{t("run")}</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  reset();
                  setSize("1");
                  setSizeUnit("GiB");
                  setRate("100");
                  setRateUnit("Mbps");
                  setEfficiency("80");
                  sizeRef.current?.focus();
                }}
              >
                {w("example")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  reset();
                  setSize("");
                  setSizeUnit("MiB");
                  setRate("100");
                  setRateUnit("Mbps");
                  setEfficiency("100");
                  sizeRef.current?.focus();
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
              <p>{t("unitsHelp")}</p>
              <p>{t("efficiencyHelp")}</p>
              <p>{t("roundingHelp")}</p>
              <p>{t("scopeHelp")}</p>
            </div>
          </details>
        </Panel>
        <Panel title={w("result")}>
          <div aria-live="polite" className="space-y-4">
            {result ? (
              <>
                <div className="rounded-md border p-3">
                  <h2 className="text-sm text-muted-foreground">
                    {t("durationTitle")}
                  </h2>
                  <p
                    data-testid="transfer-duration"
                    className="mt-2 break-words text-lg font-medium [overflow-wrap:anywhere]"
                  >
                    {duration}
                  </p>
                </div>
                <dl className="space-y-4">
                  {(["seconds", "exactSeconds", "effective"] as const).map(
                    (key) => (
                      <div key={key}>
                        <dt className="text-sm text-muted-foreground">
                          {t(key)}
                        </dt>
                        <dd
                          dir="ltr"
                          data-testid={`transfer-${key}`}
                          className="mt-1 break-all font-mono text-sm"
                        >
                          {key === "exactSeconds"
                            ? result.exactSeconds
                            : numberText(
                                key === "seconds"
                                  ? result.seconds
                                  : result.effectiveMbps,
                              )}
                          {key === "effective" ? " Mbps" : ""}
                        </dd>
                      </div>
                    ),
                  )}
                </dl>
                <p className="text-xs text-muted-foreground">
                  {t("roundingHelp")}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
            )}
          </div>
          {result && (
            <div className="[&_textarea]:field-sizing-fixed [&_textarea]:min-h-32 [&_textarea]:max-h-64">
              <Output
                key={report}
                value={report}
                label={t("report")}
                filename="transfer-time-report.txt"
              />
            </div>
          )}
        </Panel>
      </div>
    </Workbench>
  );
}
