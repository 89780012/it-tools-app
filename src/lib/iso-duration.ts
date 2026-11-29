export type DurationMode = "duration" | "seconds";
export const DURATION_MAX_INPUT = 200;
const SCALE = 1_000_000n;
// Up to 24 integer digits in total seconds, plus six fractional digits.
const MAX_MICROSECONDS = 10n ** 30n - 1n;
export type DurationErrorCode =
  | "empty"
  | "inputLimit"
  | "calendar"
  | "durationSyntax"
  | "secondsSyntax"
  | "range";
export class DurationError extends Error {
  constructor(public code: DurationErrorCode) {
    super(code);
    this.name = "DurationError";
  }
}
export interface DurationResult {
  duration: string;
  totalSeconds: string;
  totalMilliseconds: string;
  components: {
    negative: boolean;
    days: string;
    hours: string;
    minutes: string;
    seconds: string;
  };
}

function decimal(value: bigint, places: number): string {
  const scale = 10n ** BigInt(places);
  const fraction = (value % scale)
    .toString()
    .padStart(places, "0")
    .replace(/0+$/, "");
  return `${value / scale}${fraction ? `.${fraction}` : ""}`;
}

function secondsToMicroseconds(value: string): bigint {
  const [integer, fraction = ""] = value.replace(",", ".").split(".");
  return BigInt(integer) * SCALE + BigInt(fraction.padEnd(6, "0"));
}

/** Fixed-length duration subset: integer W/D/H/M and up to six decimal places in S. */
export function convertDuration(
  input: string,
  mode: DurationMode,
): DurationResult {
  if (input.length > DURATION_MAX_INPUT) throw new DurationError("inputLimit");
  const source = input.trim();
  if (!source) throw new DurationError("empty");
  let magnitude: bigint;
  const negative = source.startsWith("-");
  if (mode === "seconds") {
    if (!/^-?\d+(?:\.\d{1,6})?$/.test(source))
      throw new DurationError("secondsSyntax");
    magnitude = secondsToMicroseconds(negative ? source.slice(1) : source);
  } else {
    // Calendar years and date-part months cannot be converted without a start date.
    if (/^-?P[^T]*[YM]/.test(source)) throw new DurationError("calendar");
    const weeks = /^-?P(\d+)W$/.exec(source);
    if (weeks) {
      magnitude = BigInt(weeks[1]) * 7n * 86400n * SCALE;
    } else {
      const match =
        /^-?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:[.,]\d{1,6})?)S)?)?$/.exec(
          source,
        );
      if (
        !match ||
        !match.slice(1).some((value) => value !== undefined) ||
        (source.includes("T") &&
          !match.slice(2).some((value) => value !== undefined))
      ) {
        throw new DurationError("durationSyntax");
      }
      const [, days, hours, minutes, seconds] = match;
      magnitude =
        (BigInt(days ?? "0") * 86400n +
          BigInt(hours ?? "0") * 3600n +
          BigInt(minutes ?? "0") * 60n) *
          SCALE +
        secondsToMicroseconds(seconds ?? "0");
    }
  }
  if (magnitude > MAX_MICROSECONDS) throw new DurationError("range");
  const sign = negative && magnitude !== 0n ? "-" : "";
  const days = magnitude / (86400n * SCALE);
  const hours = (magnitude / (3600n * SCALE)) % 24n;
  const minutes = (magnitude / (60n * SCALE)) % 60n;
  const seconds = magnitude % (60n * SCALE);
  const time = `${hours ? `${hours}H` : ""}${minutes ? `${minutes}M` : ""}${seconds ? `${decimal(seconds, 6)}S` : ""}`;
  return {
    duration:
      magnitude === 0n
        ? "PT0S"
        : `${sign}P${days ? `${days}D` : ""}${time ? `T${time}` : ""}`,
    totalSeconds: sign + decimal(magnitude, 6),
    totalMilliseconds: sign + decimal(magnitude, 3),
    components: {
      negative: !!sign,
      days: days.toString(),
      hours: hours.toString(),
      minutes: minutes.toString(),
      seconds: decimal(seconds, 6),
    },
  };
}
