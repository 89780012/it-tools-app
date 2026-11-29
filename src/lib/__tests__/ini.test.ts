import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  convertIni,
  IniError,
  INI_EXAMPLE,
  INI_MAX_INPUT,
  INI_MAX_ENTRIES,
} from "../ini";
const json = (source: string) =>
  JSON.parse(convertIni(source, "toJson").output);
function fails(
  source: string,
  operation: "toJson" | "toIni",
  code: string,
  line = 0,
) {
  try {
    convertIni(source, operation);
    expect.fail("Expected an error");
  } catch (error) {
    expect(error).toBeInstanceOf(IniError);
    expect(error).toMatchObject({ code, line });
  }
}
describe("INI ↔ JSON", () => {
  it("parses global values and sections without coercion", () => {
    expect(json(INI_EXAMPLE)).toEqual({
      name: "Demo",
      enabled: "true",
      server: {
        host: "localhost",
        port: "8080",
        path: "C:\\apps\\demo",
        message: "Hello 世界 🌍",
      },
    });
  });
  it("handles BOM, all transport newlines, blank lines and full-line comments", () => {
    expect(json("\ufeff; comment\rname=Demo\r\n# comment\n[empty]\r")).toEqual({
      name: "Demo",
      empty: {},
    });
  });
  it("preserves literal dots, case, equals signs, paths and inline punctuation", () => {
    expect(
      json(
        "a.b=1=2 ; # literal\nA= true \na=false\n[foo.bar]\npath=C:\\new\\test",
      ),
    ).toEqual({
      "a.b": "1=2 ; # literal",
      A: "true",
      a: "false",
      "foo.bar": { path: "C:\\new\\test" },
    });
  });
  it("distinguishes quoted whitespace and empty values and decodes JSON escapes", () => {
    expect(
      json('a=   \nb="  "\nc="line\\n\\t\\u4e16\\u754c \\\" \\\\"'),
    ).toEqual({ a: "", b: "  ", c: 'line\n\t世界 " \\' });
  });
  it("keeps global keys ahead of sections when emitting JSON with interleaved order", () => {
    const output = convertIni(
      '{"server":{"port":"08"},"global":"yes","empty":{}}',
      "toIni",
    ).output;
    expect(output).toBe('global="yes"\n\n[server]\nport="08"\n\n[empty]\n');
    expect(json(output)).toEqual({
      global: "yes",
      server: { port: "08" },
      empty: {},
    });
  });
  it("treats prototype-related keys as data in both directions", () => {
    const source =
      "__proto__=safe\n[constructor]\nprototype=ok\n__proto__=nested";
    const config = json(source);
    expect(Object.hasOwn(config, "__proto__")).toBe(true);
    expect(config.__proto__).toBe("safe");
    expect(config.constructor.__proto__).toBe("nested");
    expect(json(convertIni(JSON.stringify(config), "toIni").output)).toEqual(
      config,
    );
    expect(({} as Record<string, unknown>).safe).toBeUndefined();
  });
  it("round trips empty objects, comment-only configs and empty sections", () => {
    expect(convertIni("{}", "toIni")).toEqual({ output: ";\n", entries: 0 });
    expect(json(";\n")).toEqual({});
    expect(json("[empty]")).toEqual({ empty: {} });
  });
  it("counts sections and values", () => {
    expect(convertIni("a=1\n[s]\nb=2\n[e]", "toJson").entries).toBe(4);
  });
  it.each(["", " \t\r\n"])("rejects blank input %j", (source) =>
    fails(source, "toJson", "empty"),
  );
  it.each([
    ["a", "syntax", 1],
    ["[s", "syntax", 1],
    ["[s] trailing", "syntax", 1],
    ["[]=x", "syntax", 1],
    ["[ ]", "name", 1],
    ["=x", "name", 1],
    ["a[b]=x", "name", 1],
    ["a#b=x", "name", 1],
    ['a="bad\\q"', "syntax", 1],
    ['a="ok" ; comment', "syntax", 1],
    ['a="unterminated', "syntax", 1],
    ["a=x\n[s]\na=1\na=2", "duplicate", 4],
    ["[s]\n[s]", "duplicate", 2],
    ["s=x\n[s]", "duplicate", 2],
    ["a=1\na=1", "duplicate", 2],
    ["a=\u0000", "syntax", 1],
  ] as const)("rejects INI %j with a line number", (source, code, line) =>
    fails(source, "toJson", code, line),
  );
  it.each([
    "[]",
    "null",
    "42",
    '"text"',
    '{"a":1}',
    '{"a":true}',
    '{"a":null}',
    '{"a":[]}',
    '{"s":{"a":0}}',
    '{"s":{"a":{}}}',
  ])("rejects unsupported JSON structure %s", (source) =>
    fails(source, "toIni", "shape"),
  );
  it.each([
    '{"a":"x","a":"x"}',
    '{"a":"x","\\u0061":"y"}',
    '{"s":{"a":"1","a":"1"}}',
  ])("rejects all duplicate JSON keys %s", (source) =>
    fails(source, "toIni", "duplicate"),
  );
  it("rejects malformed JSON", () => fails('{"a":}', "toIni", "invalidJson"));
  it.each(["", " x", "x ", "a=b", "a[b]", 'a"b', "a;b", "a#b", "a\nb"])(
    "rejects names that cannot be emitted safely %j",
    (name) => fails(JSON.stringify({ [name]: "x" }), "toIni", "name"),
  );
  it("honors input size at both boundaries for both directions", () => {
    const ini = "a=" + "x".repeat(INI_MAX_INPUT - 2);
    expect(json(ini).a.length).toBe(INI_MAX_INPUT - 2);
    fails(ini + "x", "toJson", "inputLimit");
    const source = JSON.stringify({ a: "x".repeat(INI_MAX_INPUT - 8) });
    expect(source.length).toBe(INI_MAX_INPUT);
    expect(convertIni(source, "toIni").entries).toBe(1);
    fails(source + " ", "toIni", "inputLimit");
  });
  it("honors entry boundaries for both directions, including sections", () => {
    const source = Array.from(
      { length: INI_MAX_ENTRIES },
      (_, i) => `k${i}=`,
    ).join("\n");
    const result = convertIni(source, "toJson");
    expect(result.entries).toBe(INI_MAX_ENTRIES);
    expect(convertIni(result.output, "toIni").entries).toBe(INI_MAX_ENTRIES);
    fails(source + "\n[extra]", "toJson", "entryLimit");
    const tooMany = Object.fromEntries(
      Array.from({ length: INI_MAX_ENTRIES + 1 }, (_, i) => [`k${i}`, ""]),
    );
    fails(JSON.stringify(tooMany), "toIni", "entryLimit");
  });
  it("bounds nested input before recursive parsing without counting brackets in strings", () => {
    fails("[".repeat(10_000) + "]".repeat(10_000), "toIni", "shape");
    expect(json(convertIni('{"a":"{{[\\\"\\\\"}', "toIni").output)).toEqual({
      a: '{{["\\',
    });
  });
  it("round trips 200 generated configurations including Unicode and escaped values", () => {
    const key = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_.]{0,12}$/);
    const text = fc.oneof(
      fc.string(),
      fc.constantFrom(
        "你好 🌍",
        " \t\n\r ",
        "\\path\\new",
        "#;=x",
        "\u0000",
        '"value"',
      ),
    );
    const config = fc.dictionary(key, fc.oneof(text, fc.dictionary(key, text)));
    fc.assert(
      fc.property(config, (value) => {
        expect(json(convertIni(JSON.stringify(value), "toIni").output)).toEqual(
          value,
        );
      }),
      { numRuns: 200 },
    );
  });
});
