import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  convertDuration,
  DurationError,
  DURATION_MAX_INPUT,
  type DurationMode,
} from "../iso-duration";

function fails(input: string, mode: DurationMode, code: string) {
  expect(() => convertDuration(input, mode)).toThrow(DurationError);
  try {
    convertDuration(input, mode);
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
}

describe("fixed ISO 8601 duration conversion", () => {
  it.each([
    ["P2DT3H4M5.25S", "183845.25", "P2DT3H4M5.25S", "183845250"],
    ["P2W", "1209600", "P14D", "1209600000"],
    ["PT90M", "5400", "PT1H30M", "5400000"],
    ["PT60S", "60", "PT1M", "60000"],
    ["PT24H", "86400", "P1D", "86400000"],
    ["P1DT24H60M60S", "176460", "P2DT1H1M", "176460000"],
    ["-PT0.000001S", "-0.000001", "-PT0.000001S", "-0.001"],
    ["PT1,234567S", "1.234567", "PT1.234567S", "1234.567"],
    ["-P0001DT00H00M00.100000S", "-86400.1", "-P1DT0.1S", "-86400100"],
    [
      "PT9007199254740993.000001S",
      "9007199254740993.000001",
      "P104249991374DT7H36M33.000001S",
      "9007199254740993000.001",
    ],
  ])(
    "converts %s exactly in both directions",
    (input, totalSeconds, duration, totalMilliseconds) => {
      const result = convertDuration(input, "duration");
      expect(result).toMatchObject({
        totalSeconds,
        duration,
        totalMilliseconds,
      });
      expect(convertDuration(totalSeconds, "seconds")).toEqual(result);
      expect(convertDuration(duration, "duration")).toEqual(result);
    },
  );
  it.each(["PT0S", "P0D", "P0W", "-PT0.000000S", "P0DT0H0M0S"])(
    "normalizes zero %s",
    (input) => {
      expect(convertDuration(input, "duration")).toEqual({
        duration: "PT0S",
        totalSeconds: "0",
        totalMilliseconds: "0",
        components: {
          negative: false,
          days: "0",
          hours: "0",
          minutes: "0",
          seconds: "0",
        },
      });
    },
  );
  it("exposes absolute components with a separate sign and trims only surrounding whitespace", () => {
    const result = convertDuration(" \t-P2DT3H4M5.25S\r\n", "duration");
    expect(result.components).toEqual({
      negative: true,
      days: "2",
      hours: "3",
      minutes: "4",
      seconds: "5.25",
    });
    expect(convertDuration(" -000183845.250000 ", "seconds")).toEqual(result);
  });
  it.each(["", " \r\n\t"])("rejects empty input %j in both modes", (input) => {
    fails(input, "duration", "empty");
    fails(input, "seconds", "empty");
  });
  it.each(["P1Y", "P0Y", "P1M", "-P1Y2M3DT4M", "P0MT1S"])(
    "explains calendar units %s",
    (input) => fails(input, "duration", "calendar"),
  );
  it.each([
    "P",
    "PT",
    "P1DT",
    "-P",
    "P1W2D",
    "P1WT1S",
    "P1.5W",
    "P0.5D",
    "PT1.5H",
    "PT1.5M",
    "PT.5S",
    "PT1.S",
    "PT1.1234567S",
    "PT1,1234567S",
    "PT1e3S",
    "P-1D",
    "PT-1S",
    "+PT1S",
    "pt1s",
    "PT1M1H",
    "PT1S1S",
    "PT1Sx",
    "PT１S",
    "PT١S",
    "P 1D",
    "PT1\nS",
    "1:30:00",
    "P1D/P2D",
  ])("rejects unsupported duration %j", (input) =>
    fails(input, "duration", "durationSyntax"),
  );
  it.each([
    ".5",
    "1.",
    "1,5",
    "+1",
    "1e3",
    "Infinity",
    "NaN",
    "--1",
    "1 2",
    "１２",
    "١٢",
    "1.1234567",
    "PT1S",
    "1\n2",
  ])("rejects unsupported seconds %j", (input) =>
    fails(input, "seconds", "secondsSyntax"),
  );
  it("enforces the exact magnitude boundary without floating point rounding", () => {
    const max = "999999999999999999999999.999999";
    const result = convertDuration(max, "seconds");
    expect(result.totalSeconds).toBe(max);
    expect(result.totalMilliseconds).toBe("999999999999999999999999999.999");
    expect(convertDuration(result.duration, "duration")).toEqual(result);
    expect(convertDuration("-" + max, "seconds").totalSeconds).toBe("-" + max);
    fails("1000000000000000000000000", "seconds", "range");
    fails("-1000000000000000000000000", "seconds", "range");
    fails("PT1000000000000000000000000S", "duration", "range");
    fails("P999999999999999999999999W", "duration", "range");
    fails("P999999999999999999999999DT1S", "duration", "range");
  });
  it("accepts 200 UTF-16 units but rejects 201 before trimming or parsing", () => {
    for (const mode of ["duration", "seconds"] as const) {
      const valid = mode === "duration" ? "PT1S" : "1";
      expect(
        convertDuration(valid.padEnd(DURATION_MAX_INPUT, " "), mode)
          .totalSeconds,
      ).toBe("1");
      fails(valid.padEnd(DURATION_MAX_INPUT + 1, " "), mode, "inputLimit");
      fails("💡".repeat(101), mode, "inputLimit");
    }
    expect(convertDuration("0".repeat(200), "seconds").duration).toBe("PT0S");
    expect(
      convertDuration("P" + "0".repeat(198) + "W", "duration").duration,
    ).toBe("PT0S");
  });
  it("matches independently calculated whole-second totals for mixed and overflowing units", () => {
    fc.assert(
      fc.property(
        fc.tuple(
          ...Array.from({ length: 4 }, () =>
            fc.integer({ min: 0, max: 100000 }),
          ),
        ),
        ([days, hours, minutes, seconds]) => {
          const expected = days * 86400 + hours * 3600 + minutes * 60 + seconds;
          expect(
            convertDuration(
              `P${days}DT${hours}H${minutes}M${seconds}S`,
              "duration",
            ).totalSeconds,
          ).toBe(String(expected));
        },
      ),
      { numRuns: 300 },
    );
  });
  it("round-trips signed microsecond precision throughout the supported range", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 30n - 1n), max: 10n ** 30n - 1n }),
        (value) => {
          const absolute = value < 0n ? -value : value;
          const input = `${value < 0n ? "-" : ""}${absolute / 1000000n}.${(absolute % 1000000n).toString().padStart(6, "0")}`;
          const result = convertDuration(input, "seconds");
          const reconstructed = convertDuration(result.duration, "duration");
          expect(reconstructed).toEqual(result);
          expect(convertDuration(result.totalSeconds, "seconds")).toEqual(
            result,
          );
        },
      ),
      { numRuns: 300 },
    );
  });
});
