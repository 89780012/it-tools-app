import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  analyzeCacheControl,
  CacheControlError,
  CACHE_CONTROL_MAX_INPUT,
  CACHE_CONTROL_MAX_DIRECTIVES,
} from "../cache-control";

function fails(input: string, code: string) {
  expect(() => analyzeCacheControl(input)).toThrow(CacheControlError);
  try {
    analyzeCacheControl(input);
  } catch (error) {
    expect(error).toMatchObject({ code });
  }
}
describe("Cache-Control response analysis", () => {
  it("extracts browser/shared lifetimes without treating stale windows as fresh time", () => {
    const result = analyzeCacheControl(
      "Public, MAX-AGE=300, s-maxage=3600, stale-while-revalidate=60, stale-if-error=120",
    );
    expect(result.browser).toBe("300");
    expect(result.shared).toBe("3600");
    expect(result.normalized).toBe(
      "public, max-age=300, s-maxage=3600, stale-while-revalidate=60, stale-if-error=120",
    );
    expect(result.notes.map((n) => n.code)).toEqual([
      "public",
      "s-maxage",
      "stale-while-revalidate",
      "stale-if-error",
    ]);
  });
  it("accepts a case-insensitive field prefix, tabs and empty list elements", () => {
    const result = analyzeCacheControl(
      '\tCaChE-CoNtRoL:\t, MAX-AGE = "0000", , immutable,\t',
    );
    expect(result.directives).toEqual([
      { name: "max-age", value: "0000", quoted: true },
      { name: "immutable", value: null, quoted: false },
    ]);
    expect(result.browser).toBe("0");
    expect(result.shared).toBe("0");
  });
  it("preserves exact durations beyond Number precision and normalizes only summary leading zeros", () => {
    const result = analyzeCacheControl("max-age=0009007199254740993123456789");
    expect(result.directives[0].value).toBe("0009007199254740993123456789");
    expect(result.shared).toBe("9007199254740993123456789");
  });
  it("distinguishes absent lifetimes and treats request-only directives as uninterpreted extensions", () => {
    const result = analyzeCacheControl(
      "no-cache, max-stale=60, min-fresh=10, only-if-cached",
    );
    expect(result.browser).toBeNull();
    expect(result.shared).toBeNull();
    expect(result.notes).toContainEqual({
      code: "unknown",
      names: "max-stale, min-fresh, only-if-cached",
    });
  });
  it("does not silently select a duplicate freshness value, even when the values match", () => {
    const result = analyzeCacheControl(
      "max-age=10, max-age=10, s-maxage=20, s-maxage=30, no-store, no-store",
    );
    expect(result.browser).toBe("ambiguous");
    expect(result.shared).toBe("ambiguous");
    expect(result.directives).toHaveLength(6);
    expect(result.notes[0]).toEqual({
      code: "duplicate",
      names: "max-age, s-maxage, no-store",
    });
    expect(
      analyzeCacheControl("max-age=10, s-maxage=20, s-maxage=30").browser,
    ).toBe("10");
  });
  it("keeps shared ambiguity instead of falling back to max-age", () => {
    expect(
      analyzeCacheControl("max-age=10, s-maxage=20, s-maxage=30").shared,
    ).toBe("ambiguous");
  });
  it("distinguishes qualified private/no-cache from whole-response restrictions", () => {
    const result = analyzeCacheControl(
      'private="Set-Cookie, Authorization", no-cache="ETag, X-Token"',
    );
    expect(result.directives.map((d) => d.value)).toEqual([
      "Set-Cookie, Authorization",
      "ETag, X-Token",
    ]);
    expect(result.notes.map((n) => n.code)).toEqual([
      "no-cache-fields",
      "private-fields",
    ]);
    expect(
      analyzeCacheControl(
        "private, public, no-cache, no-store, max-age=60",
      ).notes.map((n) => n.code),
    ).toEqual(["conflict", "no-store", "no-cache", "private", "public"]);
  });
  it("retains both whole-response and qualified restrictions when directives repeat", () => {
    const result = analyzeCacheControl(
      'private, private="Set-Cookie", no-cache="ETag", no-cache',
    );
    expect(result.notes.map((note) => note.code)).toEqual([
      "duplicate",
      "no-cache",
      "no-cache-fields",
      "private",
      "private-fields",
    ]);
  });
  it("round-trips quoted extension values and preserves case", () => {
    const input = 'X-Note="A, B\\\"C\\\\D", x-empty="", x-token=AbC';
    const result = analyzeCacheControl(input);
    expect(result.directives).toEqual([
      { name: "x-note", value: 'A, B"C\\D', quoted: true },
      { name: "x-empty", value: "", quoted: true },
      { name: "x-token", value: "AbC", quoted: false },
    ]);
    expect(analyzeCacheControl(result.normalized).directives).toEqual(
      result.directives,
    );
  });
  it.each(["", " \t", ",,,", "Cache-Control: , "])(
    "rejects input without directives: %j",
    (input) => fails(input, "empty"),
  );
  it.each([
    "max-age=-1",
    "max-age=1.5",
    "s-maxage=+2",
    "max-age",
    'stale-if-error="-1"',
    'stale-while-revalidate=""',
    'max-age="1e3"',
  ])("rejects invalid seconds: %j", (input) => fails(input, "seconds"));
  it.each([
    "public=1",
    'no-store=""',
    "must-revalidate=yes",
    "immutable=true",
    "proxy-revalidate=0",
    "must-understand=x",
  ])("rejects values on flag directives: %j", (input) =>
    fails(input, "flagValue"),
  );
  it.each([
    "private=Set-Cookie",
    'no-cache=""',
    'private="a,,b"',
    'no-cache="a b"',
    'private="a:b"',
  ])("rejects invalid qualified fields: %j", (input) =>
    fails(input, "fieldNames"),
  );
  it.each([
    "max-age=",
    "max-age=10 no-store",
    "no-store\npublic",
    "no-store\r\nCache-Control: public",
    "Cache-Control : public",
    'x="unterminated',
    'x="trailing\\',
    'x="ok"extra',
    "x=a/b",
    'x="a\u0000b"',
    'x="a\u007fb"',
    'x="你好"',
    'x="a\\\nb"',
    'x-note="ok", :bad',
  ])("rejects malformed field syntax and controls: %j", (input) =>
    fails(input, "syntax"),
  );
  it("reports a one-based location in the original input", () => {
    try {
      analyzeCacheControl("Cache-Control: public;");
    } catch (error) {
      expect(error).toMatchObject({ code: "syntax", position: 22 });
    }
  });
  it("supports every documented note and safe extension names", () => {
    const result = analyzeCacheControl(
      "must-understand, must-revalidate, proxy-revalidate, immutable, __proto__=ok, constructor=ok",
    );
    expect(result.notes.map((n) => n.code)).toEqual([
      "must-revalidate",
      "proxy-revalidate",
      "immutable",
      "must-understand",
      "unknown",
    ]);
    expect(result.notes.at(-1)?.names).toBe("__proto__, constructor");
  });
  it("enforces exact size/count boundaries without truncation", () => {
    const input = 'x="' + "a".repeat(CACHE_CONTROL_MAX_INPUT - 4) + '"';
    expect(analyzeCacheControl(input).directives[0].value).toHaveLength(
      CACHE_CONTROL_MAX_INPUT - 4,
    );
    fails(input + " ", "inputLimit");
    expect(
      analyzeCacheControl(
        Array(CACHE_CONTROL_MAX_DIRECTIVES).fill("public").join(","),
      ).directives,
    ).toHaveLength(100);
    fails(Array(101).fill("public").join(","), "directiveLimit");
  });
  it("preserves arbitrary ASCII quoted extension values through normalization", () => {
    fc.assert(
      fc.property(
        fc.string({
          unit: fc
            .integer({ min: 32, max: 126 })
            .map((n) => String.fromCharCode(n)),
          maxLength: 300,
        }),
        (value) => {
          const quoted = 'x-note="' + value.replace(/["\\]/g, "\\$&") + '"';
          const result = analyzeCacheControl(quoted);
          expect(result.directives[0].value).toBe(value);
          expect(analyzeCacheControl(result.normalized).directives).toEqual(
            result.directives,
          );
        },
      ),
      { numRuns: 200 },
    );
  });
});
