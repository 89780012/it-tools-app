import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  parseHttpHeaders,
  formatHttpHeaders,
  HttpHeadersError,
  HTTP_HEADERS_EXAMPLE,
  HTTP_HEADERS_MAX_INPUT,
  HTTP_HEADERS_MAX_FIELDS,
} from "../http-headers";

function fails(input: string, code: string, line = 0) {
  try {
    parseHttpHeaders(input);
    expect.fail("Expected parsing to fail");
  } catch (error) {
    expect(error).toBeInstanceOf(HttpHeadersError);
    expect(error).toMatchObject({ code, line });
  }
}

describe("HTTP header parsing", () => {
  it("preserves repeated field order, name casing and values from the example", () => {
    const parsed = parseHttpHeaders(
      HTTP_HEADERS_EXAMPLE.replace(/\n/g, "\r\n"),
    );
    expect(parsed.startLine).toBe("HTTP/1.1 200 OK");
    expect(parsed.headers).toEqual([
      { name: "Content-Type", value: "application/json; charset=utf-8" },
      { name: "Cache-Control", value: "private, max-age=0" },
      { name: "Set-Cookie", value: "session=demo; Path=/; HttpOnly" },
      { name: "Set-Cookie", value: "theme=dark; Path=/" },
      { name: "X-Request-ID", value: "example:123" },
      { name: "X-Empty", value: "" },
    ]);
    expect(parsed.uniqueNames).toBe(5);
    expect(JSON.parse(formatHttpHeaders(parsed, "ordered"))).toEqual({
      startLine: parsed.startLine,
      headers: parsed.headers,
    });
  });
  it("groups case-insensitively into arrays without splitting commas or interpreting values", () => {
    const parsed = parseHttpHeaders(
      'Set-Cookie: a=1; Expires=Wed, 21 Oct 2030 07:28:00 GMT\nX-A: 0\nset-cookie: b=2\nx-a: false\nEmpty:\nX-JSON: {"a":1}',
    );
    expect(JSON.parse(formatHttpHeaders(parsed, "grouped"))).toEqual({
      startLine: null,
      headers: {
        "set-cookie": ["a=1; Expires=Wed, 21 Oct 2030 07:28:00 GMT", "b=2"],
        "x-a": ["0", "false"],
        empty: [""],
        "x-json": ['{"a":1}'],
      },
    });
    expect(parsed.uniqueNames).toBe(4);
  });
  it("trims only surrounding SP and HTAB and keeps Unicode, markup, quotes and internal whitespace", () => {
    const parsed = parseHttpHeaders(
      'X-Text:\t <tag>你好 🌍  a\tb "quoted" \t\nX-Blank: \t\nX-WS:\u00a0v\u00a0',
    );
    expect(parsed.headers.map(({ value }) => value)).toEqual([
      '<tag>你好 🌍  a\tb "quoted"',
      "",
      "\u00a0v\u00a0",
    ]);
  });
  it("preserves long internal whitespace near the input limit while trimming the edges", () => {
    const value = `a${" \t".repeat(49_990)}b`;
    expect(parseHttpHeaders(`X: \t${value} \t`).headers[0].value).toBe(value);
  });
  it("accepts every HTTP token punctuation character in names", () => {
    const name = "!#$%&'*+-.^_`|~09AZaz";
    expect(parseHttpHeaders(`${name}: x`).headers[0].name).toBe(name);
  });
  it.each([
    "HTTP/1.0 204",
    "HTTP/1.1 200 OK",
    "HTTP/2 200",
    "HTTP/2.0 404 Not Found",
    "HTTP/3 503 Unavailable",
    "HTTP/3.0 101 Switching Protocols",
  ])("accepts a status line: %s", (startLine) => {
    expect(parseHttpHeaders(`${startLine}\nX: y`).startLine).toBe(startLine);
  });
  it.each([
    "GET /path?q=1 HTTP/1.1",
    "OPTIONS * HTTP/1.0",
    "CONNECT example.com:443 HTTP/1.1",
    "CUSTOM-METHOD https://example.com/x HTTP/2",
    "GET / HTTP/3.0",
  ])("accepts a request line: %s", (startLine) => {
    expect(parseHttpHeaders(`${startLine}\nHost: example.com`).startLine).toBe(
      startLine,
    );
  });
  it("allows start-line-only blocks and trailing empty lines", () => {
    expect(parseHttpHeaders("HTTP/2 204\n\n\n")).toEqual({
      startLine: "HTTP/2 204",
      headers: [],
      uniqueNames: 0,
    });
    expect(parseHttpHeaders("A: b\r\n\r\n").headers).toEqual([
      { name: "A", value: "b" },
    ]);
  });
  it("keeps prototype property names as data without mutating prototypes or input", () => {
    const parsed = parseHttpHeaders(
      "__proto__: one\nConstructor: two\nprototype: three\n__proto__: four",
    );
    const before = structuredClone(parsed);
    const json = JSON.parse(formatHttpHeaders(parsed, "grouped"));
    expect(Object.keys(json.headers)).toEqual([
      "__proto__",
      "constructor",
      "prototype",
    ]);
    expect(json.headers.__proto__).toEqual(["one", "four"]);
    expect(json.headers.constructor).toEqual(["two"]);
    expect(parsed).toEqual(before);
    expect(({} as Record<string, unknown>).one).toBeUndefined();
  });
  it.each(["", " \t\r\n"])("rejects empty input %j", (input) =>
    fails(input, "empty"),
  );
  it.each([
    "Missing colon",
    "Bad Name: value",
    "Name : value",
    "Name\t: value",
    ":status: 200",
    ": value",
    "非ASCII: value",
    "X(A): value",
    "HTTP/1.1 600 Wrong",
    "HTTP/9 200 OK",
    "GET /some path HTTP/1.1",
    "GET / HTTP/1.2",
  ])("rejects invalid syntax: %s", (input) => fails(input, "syntax", 1));
  it.each([" folded", "\tfolded"])(
    "rejects obsolete folding %j",
    (continuation) => fails(`A: b\n${continuation}`, "folded", 2),
  );
  it.each(["\x00", "\x08", "\x0b", "\x0c", "\r", "\x1f", "\x7f"])(
    "rejects control character %j with line number",
    (control) => fails(`X: ok\nY: bad${control}`, "control", 2),
  );
  it.each([
    "X: y\n\nbody",
    "HTTP/1.1 100 Continue\n\nHTTP/1.1 200 OK",
    "X: y\n\nZ: a",
    "\nX: y",
  ])("rejects content after a blank line %j", (input) =>
    fails(input, "extraContent", input.startsWith("\n") ? 2 : 3),
  );
  it("only accepts a start line in the first physical line", () =>
    fails("X: a\nHTTP/2 200", "syntax", 2));
  it("accepts the exact input limit and rejects one unit beyond it before parsing", () => {
    expect(
      parseHttpHeaders(`X:${"a".repeat(HTTP_HEADERS_MAX_INPUT - 2)}`).headers[0]
        .value.length,
    ).toBe(HTTP_HEADERS_MAX_INPUT - 2);
    fails(`X:${"a".repeat(HTTP_HEADERS_MAX_INPUT - 1)}`, "inputLimit");
    fails(" ".repeat(HTTP_HEADERS_MAX_INPUT + 1), "inputLimit");
  });
  it("accepts exactly the field limit and rejects the next field", () => {
    const input = Array.from(
      { length: HTTP_HEADERS_MAX_FIELDS },
      () => "X: a",
    ).join("\n");
    expect(parseHttpHeaders(input).headers).toHaveLength(
      HTTP_HEADERS_MAX_FIELDS,
    );
    fails(`${input}\nX: b`, "fieldLimit", HTTP_HEADERS_MAX_FIELDS + 1);
  });
  it("preserves random legal field lists in order and in grouped values", () => {
    const name = fc.string({
      unit: fc.constantFrom(..."abAB019-_."),
      minLength: 1,
      maxLength: 20,
    });
    const value = fc.string({
      unit: fc.constantFrom(...'az09,:;=/"<>& ', "界", "🌍", "\t"),
      maxLength: 60,
    });
    fc.assert(
      fc.property(
        fc.array(fc.record({ name, value }), { minLength: 1, maxLength: 30 }),
        (fields) => {
          const expected = fields.map(({ name, value }) => ({
            name,
            value: value.replace(/^[ \t]+|[ \t]+$/g, ""),
          }));
          const parsed = parseHttpHeaders(
            fields.map(({ name, value }) => `${name}: ${value}`).join("\r\n"),
          );
          expect(
            JSON.parse(formatHttpHeaders(parsed, "ordered")).headers,
          ).toEqual(expected);
          const grouped = JSON.parse(
            formatHttpHeaders(parsed, "grouped"),
          ).headers;
          for (const key of new Set(
            fields.map((field) => field.name.toLowerCase()),
          )) {
            expect(grouped[key]).toEqual(
              expected
                .filter((field) => field.name.toLowerCase() === key)
                .map((field) => field.value),
            );
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
