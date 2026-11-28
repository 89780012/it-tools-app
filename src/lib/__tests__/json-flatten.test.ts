import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  JsonFlattenError,
  transformJsonFlatten,
  FLATTEN_MAX_DEPTH,
  FLATTEN_MAX_INPUT,
  FLATTEN_MAX_PATH,
} from "../json-flatten";
const flatten = (s: string) =>
  transformJsonFlatten(s, "flatten", "compact").output;
const restore = (s: string) =>
  transformJsonFlatten(s, "unflatten", "compact").output;
function error(
  source: string,
  code: string,
  mode: "flatten" | "unflatten" = "flatten",
) {
  try {
    transformJsonFlatten(source, mode);
    expect.fail("Expected validation error");
  } catch (caught) {
    expect(caught).toBeInstanceOf(JsonFlattenError);
    expect((caught as JsonFlattenError).code).toBe(code);
  }
}
describe("JSON object flattening", () => {
  it("flattens objects, leaves arrays intact and preserves exact numeric spelling", () => {
    const source =
      '{"user":{"name":"Ada","active":false,"score":0},"list":[{"x":{"y":2}},null],"big":9007199254740993,"decimal":1.2300e+50,"neg":-0}';
    expect(flatten(source)).toBe(
      '{"/user/name":"Ada","/user/active":false,"/user/score":0,"/list":[{"x":{"y":2}},null],"/big":9007199254740993,"/decimal":1.2300e+50,"/neg":-0}',
    );
    expect(restore(flatten(source))).toBe(source);
  });
  it.each(["null", "true", "0", '""', "[]", "{}", '[{"a":1}]', '"你好😀"'])(
    "round trips root value %s",
    (source) => {
      expect(flatten(source)).toBe(`{"":${source}}`);
      expect(restore(flatten(source))).toBe(source);
    },
  );
  it("escapes slash and tilde once and preserves empty, dotted, Unicode and numeric keys", () => {
    const source =
      '{"":{"":null},"a/b":{"~1":{},"a.b":[]},"0":{"01":"😀"},"a%20b":"字"}';
    expect(flatten(source)).toBe(
      '{"/0/01":"😀","//":null,"/a~1b/~01":{},"/a~1b/a.b":[],"/a%20b":"字"}',
    );
    expect(JSON.parse(restore(flatten(source)))).toEqual(JSON.parse(source));
    expect(restore('{"/0":"zero","/1":"one"}')).toBe('{"0":"zero","1":"one"}');
  });
  it("handles prototype-related keys as data without polluting prototypes", () => {
    const source =
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"safe":1}},"toString":{}}';
    expect(restore(flatten(source))).toBe(source);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it("accepts an empty map and restores entries in any path order", () => {
    expect(restore("{}")).toBe("{}");
    expect(JSON.parse(restore('{"/b/x":2,"/a":1,"/b/y":3}'))).toEqual({
      b: { x: 2, y: 3 },
      a: 1,
    });
  });
  it("supports compact, 2-space and 4-space output", () => {
    expect(transformJsonFlatten('{"a":1}', "flatten").output).toBe(
      '{\n  "/a": 1\n}',
    );
    expect(transformJsonFlatten('{"/a/b":1}', "unflatten", "4").output).toBe(
      '{\n    "a": {\n        "b": 1\n    }\n}',
    );
  });
  it("reports entry count including the root value", () => {
    expect(transformJsonFlatten('{"a":1,"b":{}}', "flatten").entries).toBe(2);
    expect(transformJsonFlatten('{"":null}', "unflatten").entries).toBe(1);
    expect(transformJsonFlatten("{}", "unflatten").entries).toBe(0);
  });
  it("round trips 200 arbitrary JSON documents with fast-check", () => {
    fc.assert(
      fc.property(fc.jsonValue({ maxDepth: 8 }), (value) => {
        const source = JSON.stringify(value);
        expect(JSON.parse(restore(flatten(source)))).toEqual(
          JSON.parse(source),
        );
      }),
      { numRuns: 200 },
    );
  });
});
describe("JSON flatten validation and bounds", () => {
  it.each(["", " \n\t"])("rejects empty input %j", (source) =>
    error(source, "empty"),
  );
  it.each([
    "{",
    '{"x":NaN}',
    "[1,]",
    '{"a":undefined}',
    "null true",
    "\ufeff{}",
  ])("rejects malformed JSON %j", (source) => error(source, "invalidJson"));
  it.each([
    '{"a":1,"a":1}',
    '{"a":1,"a":2}',
    '{"a":1,"\\u0061":1}',
    '[{"x":{},"x":{}}]',
  ])("rejects all duplicate keys %s", (source) =>
    error(source, "duplicateKey"),
  );
  it.each(["[]", "null", "1", '"text"'])(
    "requires an object map %s",
    (source) => error(source, "invalidMap", "unflatten"),
  );
  it.each(["a.b", "#/a", "/a~", "/a~2", "/a~x"])(
    "rejects invalid pointer %s",
    (path) =>
      error(JSON.stringify({ [path]: 1 }), "invalidPointer", "unflatten"),
  );
  it("rejects non-empty object leaf values", () =>
    error('{"/a":{"b":1}}', "invalidLeaf", "unflatten"));
  it.each([
    '{"/a":1,"/a/b":2}',
    '{"/a/b":2,"/a":1}',
    '{"":[],"/a":1}',
    '{"/a":{},"/a/b":1}',
    '{"/a/b":1,"":null}',
    '{"/a~1b":[],"/a~1b/c":1}',
  ])("rejects overlapping paths in either order: %s", (source) =>
    error(source, "conflict", "unflatten"),
  );
  it("enforces the input limit at the boundary", () => {
    expect(flatten(" ".repeat(FLATTEN_MAX_INPUT - 2) + "{}")).toBe('{"":{}}');
    error(" ".repeat(FLATTEN_MAX_INPUT - 1) + "{}", "inputLimit");
  });
  it("bounds parsing and resulting depth, ignoring brackets and escapes inside strings", () => {
    expect(flatten('"[\\\"{]}"')).toBe('{"":"[\\\"{]}"}');
    const nested =
      '{"a":'.repeat(FLATTEN_MAX_DEPTH) + "1" + "}".repeat(FLATTEN_MAX_DEPTH);
    expect(restore(flatten(nested))).toBe(nested);
    error('{"a":' + nested + "}", "depthLimit");
    const path = "/a".repeat(FLATTEN_MAX_DEPTH + 1);
    error(JSON.stringify({ [path]: 1 }), "depthLimit", "unflatten");
    error(
      '{"/a/b":' + "[".repeat(63) + "0" + "]".repeat(63) + "}",
      "depthLimit",
      "unflatten",
    );
  });
  it("limits encoded paths for both operations", () => {
    const key = "x".repeat(FLATTEN_MAX_PATH - 1);
    expect(restore(flatten(JSON.stringify({ [key]: 1 })))).toBe(
      JSON.stringify({ [key]: 1 }),
    );
    error(JSON.stringify({ [key + "x"]: 1 }), "pathLimit");
    error(JSON.stringify({ ["/" + key + "x"]: 1 }), "pathLimit", "unflatten");
    error(
      JSON.stringify({ ["~".repeat(FLATTEN_MAX_PATH / 2)]: 1 }),
      "pathLimit",
    );
  });
  it("bounds amplification from repeated long path prefixes", () => {
    const children = Object.fromEntries(
      Array.from({ length: 25_000 }, (_, i) => [i, 0]),
    );
    const source = JSON.stringify({ ["x".repeat(220)]: children });
    expect(source.length).toBeLessThan(FLATTEN_MAX_INPUT);
    error(source, "outputLimit");
  });
});
