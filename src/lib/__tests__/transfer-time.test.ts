import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  calculateTransferTime,
  TransferTimeError,
  TRANSFER_SIZE_UNITS,
  TRANSFER_RATE_UNITS,
  type TransferSizeUnit,
  type TransferRateUnit,
} from "../transfer-time";

const sizeFactors = [
  1n,
  8n,
  8000n,
  8000000n,
  8000000000n,
  8000000000000n,
  8000000000000000n,
  8000000000000000000n,
  8192n,
  8388608n,
  8589934592n,
  8796093022208n,
  9007199254740992n,
  9223372036854775808n,
];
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
const calc = (size: string, rate = "1", efficiency = "100") =>
  calculateTransferTime(size, "b", rate, "bps", efficiency);

function fails(
  size: string,
  rate: string,
  efficiency: string,
  code: string,
  field: string,
) {
  try {
    calc(size, rate, efficiency);
    throw new Error("Accepted invalid input");
  } catch (error) {
    expect(error).toBeInstanceOf(TransferTimeError);
    expect(error).toMatchObject({ code, field });
  }
}

describe("file transfer duration", () => {
  it("calculates the realistic GiB/Mbps utilization example exactly", () => {
    expect(calculateTransferTime("1", "GiB", "100", "Mbps", "80")).toEqual({
      seconds: { value: "107.3741824", approximate: false },
      exactSeconds: "8388608/78125",
      effectiveMbps: { value: "80", approximate: false },
      duration: { days: "0", hours: "0", minutes: "1", seconds: "47.375" },
    });
  });
  it("distinguishes SI/IEC sizes and bit/byte rates", () => {
    expect(calculateTransferTime("1", "MB", "1", "MB/s").exactSeconds).toBe(
      "1",
    );
    expect(calculateTransferTime("1", "MB", "1", "Mbps").exactSeconds).toBe(
      "8",
    );
    expect(calculateTransferTime("1", "MiB", "1", "MB/s").seconds.value).toBe(
      "1.048576",
    );
    expect(calculateTransferTime("1", "GiB", "1", "MiB/s").exactSeconds).toBe(
      "1024",
    );
    expect(calculateTransferTime("1", "B", "1", "B/s", "50").exactSeconds).toBe(
      "2",
    );
  });
  it("handles all size and speed units against independently listed bit values", () => {
    TRANSFER_SIZE_UNITS.forEach((unit, index) =>
      expect(calculateTransferTime("1", unit, "1", "bps").exactSeconds).toBe(
        sizeFactors[index].toString(),
      ),
    );
    TRANSFER_RATE_UNITS.forEach((unit, index) =>
      expect(
        calculateTransferTime(rateFactors[index].toString(), "b", "1", unit)
          .exactSeconds,
      ).toBe("1"),
    );
  });
  it("preserves large integers and tiny fractional quantities", () => {
    expect(calc("9007199254740993").exactSeconds).toBe("9007199254740993");
    expect(calc("9".repeat(60)).exactSeconds).toBe("9".repeat(60));
    const tiny = `0.${"0".repeat(29)}1`;
    expect(calc("1", tiny, tiny).exactSeconds).toBe((10n ** 62n).toString());
    const result = calc(tiny);
    expect(result.seconds).toEqual({ value: "0", approximate: true });
    expect(result.duration.seconds).toBe("0.001");
    expect(result.exactSeconds).toBe(`1/${10n ** 30n}`);
  });
  it("accepts zero size and whitespace without dividing by zero", () => {
    const result = calc(" \t000.000\n", " 1.00 ", " 100.0 ");
    expect(result.exactSeconds).toBe("0");
    expect(result.seconds).toEqual({ value: "0", approximate: false });
    expect(result.duration).toEqual({
      days: "0",
      hours: "0",
      minutes: "0",
      seconds: "0",
    });
    expect(calc("0".padStart(200, " ")).exactSeconds).toBe("0");
  });
  it("keeps recurring exact fractions and rounds display half up", () => {
    expect(calc("1", "3").exactSeconds).toBe("1/3");
    expect(calc("1", "3").seconds).toEqual({
      value: "0.333333333333",
      approximate: true,
    });
    expect(calc("1", "3").duration.seconds).toBe("0.334");
    expect(calc("0.0000000000005").seconds).toEqual({
      value: "0.000000000001",
      approximate: true,
    });
    expect(calc("0.0000000000004999").seconds).toEqual({
      value: "0",
      approximate: true,
    });
    expect(calc("999.9999999999995").seconds.value).toBe("1000");
  });
  it("rounds duration upward across minute, hour and day boundaries", () => {
    expect(calc("59.9990001").duration).toEqual({
      days: "0",
      hours: "0",
      minutes: "1",
      seconds: "0",
    });
    expect(calc("3599.9990001").duration).toEqual({
      days: "0",
      hours: "1",
      minutes: "0",
      seconds: "0",
    });
    expect(calc("86399.9990001").duration).toEqual({
      days: "1",
      hours: "0",
      minutes: "0",
      seconds: "0",
    });
    expect(calc("90061.001").duration).toEqual({
      days: "1",
      hours: "1",
      minutes: "1",
      seconds: "1.001",
    });
  });
  it("matches the rational transfer identity for 200 random sizes, speeds, units and utilization values", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 10n ** 30n }),
        fc.bigInt({ min: 1n, max: 10n ** 20n }),
        fc.integer({ min: 0, max: 13 }),
        fc.integer({ min: 0, max: 11 }),
        fc.integer({ min: 1, max: 100 }),
        (size, rate, sizeIndex, rateIndex, efficiency) => {
          const result = calculateTransferTime(
            `${size}.123`,
            TRANSFER_SIZE_UNITS[sizeIndex],
            `${rate}.456`,
            TRANSFER_RATE_UNITS[rateIndex],
            efficiency.toString(),
          );
          const [n, d = 1n] = result.exactSeconds.split("/").map(BigInt);
          expect(
            n *
              (rate * 1000n + 456n) *
              rateFactors[rateIndex] *
              BigInt(efficiency),
          ).toBe(d * (size * 1000n + 123n) * sizeFactors[sizeIndex] * 100n);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("field-specific errors and boundaries", () => {
  it.each(["", " \n\t"])("requires each field %j", (input) => {
    fails(input, "1", "100", "required", "size");
    fails("1", input, "100", "required", "rate");
    fails("1", "1", input, "required", "efficiency");
  });
  it.each([
    "-1",
    "+1",
    "1,5",
    "1,000",
    "1e3",
    "NaN",
    "Infinity",
    "0x10",
    ".5",
    "1.",
    "١",
    "１",
    "1 B",
    "1\n2",
  ])("rejects malformed values in every field: %j", (input) => {
    fails(input, "1", "100", "format", "size");
    fails("1", input, "100", "format", "rate");
    fails("1", "1", input, "format", "efficiency");
  });
  it.each(["1".repeat(61), `0.${"1".repeat(31)}`, "0".padStart(201, " ")])(
    "enforces length and decimal limits in every field",
    (input) => {
      fails(input, "1", "100", "limit", "size");
      fails("1", input, "100", "limit", "rate");
      fails("1", "1", input, "limit", "efficiency");
    },
  );
  it("requires positive speed even for a zero-length transfer", () => {
    fails("1", "0.000", "100", "positive", "rate");
    fails("0", "0", "100", "positive", "rate");
  });
  it("enforces the open/closed utilization bounds exactly", () => {
    fails("1", "1", "0", "efficiency", "efficiency");
    fails(
      "1",
      "1",
      "100.000000000000000000000000001",
      "efficiency",
      "efficiency",
    );
    expect(calc("1", "1", "100.000").exactSeconds).toBe("1");
    expect(calc("1", "1", "0.5").exactSeconds).toBe("200");
  });
  it("rejects unsupported unit symbols", () => {
    expect(() =>
      calculateTransferTime("1", "KB" as TransferSizeUnit, "1", "bps"),
    ).toThrow("unit");
    expect(() =>
      calculateTransferTime("1", "B", "1", "mbps" as TransferRateUnit),
    ).toThrow("unit");
  });
});
