export const TRANSFER_SIZE_UNITS = [
  "b",
  "B",
  "kB",
  "MB",
  "GB",
  "TB",
  "PB",
  "EB",
  "KiB",
  "MiB",
  "GiB",
  "TiB",
  "PiB",
  "EiB",
] as const;
export const TRANSFER_RATE_UNITS = [
  "bps",
  "kbps",
  "Mbps",
  "Gbps",
  "Tbps",
  "B/s",
  "kB/s",
  "MB/s",
  "GB/s",
  "KiB/s",
  "MiB/s",
  "GiB/s",
] as const;
export type TransferSizeUnit = (typeof TRANSFER_SIZE_UNITS)[number];
export type TransferRateUnit = (typeof TRANSFER_RATE_UNITS)[number];
type Field = "size" | "rate" | "efficiency";
type Rational = { n: bigint; d: bigint };
export class TransferTimeError extends Error {
  constructor(
    public code:
      "required" | "format" | "limit" | "positive" | "efficiency" | "unit",
    public field: Field,
  ) {
    super(code);
  }
}
function parse(input: string, field: Field): Rational {
  if (input.length > 200) throw new TransferTimeError("limit", field);
  const source = input.trim();
  if (!source) throw new TransferTimeError("required", field);
  if (!/^\d+(?:\.\d+)?$/.test(source))
    throw new TransferTimeError("format", field);
  const [whole, frac = ""] = source.split(".");
  if (whole.length + frac.length > 60 || frac.length > 30)
    throw new TransferTimeError("limit", field);
  return { n: BigInt(whole + frac), d: 10n ** BigInt(frac.length) };
}
function reduce(n: bigint, d: bigint): Rational {
  let a = n,
    b = d;
  while (b) {
    [a, b] = [b, a % b];
  }
  return { n: n / a, d: d / a };
}
function display({ n, d }: Rational) {
  const scale = 1000000000000n;
  const scaled = n * scale;
  const remainder = scaled % d;
  const rounded = scaled / d + (remainder * 2n >= d ? 1n : 0n);
  const digits = rounded.toString().padStart(13, "0");
  return {
    value: `${digits.slice(0, -12)}.${digits.slice(-12)}`.replace(/\.?0+$/, ""),
    approximate: remainder !== 0n,
  };
}
function sizeFactor(unit: TransferSizeUnit) {
  if (unit === "b") return 1n;
  if (unit === "B") return 8n;
  const index = TRANSFER_SIZE_UNITS.indexOf(unit);
  return index < 8
    ? 8n * 1000n ** BigInt(index - 1)
    : 8n * 1024n ** BigInt(index - 7);
}
const rateFactors = [
  1n,
  1000n,
  1000000n,
  1000000000n,
  1000000000000n,
  8n,
  8000n,
  8000000n,
  8000000000n,
  8192n,
  8388608n,
  8589934592n,
];

export function calculateTransferTime(
  sizeInput: string,
  sizeUnit: TransferSizeUnit,
  rateInput: string,
  rateUnit: TransferRateUnit,
  efficiencyInput = "100",
) {
  if (!TRANSFER_SIZE_UNITS.includes(sizeUnit))
    throw new TransferTimeError("unit", "size");
  if (!TRANSFER_RATE_UNITS.includes(rateUnit))
    throw new TransferTimeError("unit", "rate");
  const size = parse(sizeInput, "size"),
    rate = parse(rateInput, "rate"),
    efficiency = parse(efficiencyInput, "efficiency");
  if (!rate.n) throw new TransferTimeError("positive", "rate");
  if (!efficiency.n || efficiency.n > 100n * efficiency.d)
    throw new TransferTimeError("efficiency", "efficiency");
  const rateFactor = rateFactors[TRANSFER_RATE_UNITS.indexOf(rateUnit)];
  const effective = reduce(
    rate.n * rateFactor * efficiency.n,
    rate.d * efficiency.d * 100n,
  );
  const seconds = reduce(
    size.n * sizeFactor(sizeUnit) * effective.d,
    size.d * effective.n,
  );
  // Round up to milliseconds so a positive transfer never displays as zero time.
  const millis = (seconds.n * 1000n + seconds.d - 1n) / seconds.d;
  const secondPart = (millis % 60000n).toString().padStart(4, "0");
  return {
    seconds: display(seconds),
    exactSeconds:
      seconds.d === 1n ? seconds.n.toString() : `${seconds.n}/${seconds.d}`,
    effectiveMbps: display({ n: effective.n, d: effective.d * 1000000n }),
    duration: {
      days: (millis / 86400000n).toString(),
      hours: ((millis / 3600000n) % 24n).toString(),
      minutes: ((millis / 60000n) % 60n).toString(),
      seconds: `${secondPart.slice(0, -3)}.${secondPart.slice(-3)}`.replace(
        /\.?0+$/,
        "",
      ),
    },
  };
}
