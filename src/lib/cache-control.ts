export const CACHE_CONTROL_MAX_INPUT = 20_000;
export const CACHE_CONTROL_MAX_DIRECTIVES = 100;
export const CACHE_CONTROL_EXAMPLE =
  "public, max-age=300, s-maxage=3600, stale-while-revalidate=60";

export type CacheControlErrorCode =
  | "empty"
  | "inputLimit"
  | "directiveLimit"
  | "syntax"
  | "seconds"
  | "flagValue"
  | "fieldNames";
export class CacheControlError extends Error {
  constructor(
    public code: CacheControlErrorCode,
    public position = 1,
  ) {
    super(code);
  }
}
export interface CacheDirective {
  name: string;
  value: string | null;
  quoted: boolean;
}
export type CacheNote = { code: string; names?: string };
export interface CacheControlResult {
  directives: CacheDirective[];
  normalized: string;
  browser: string | null;
  shared: string | null;
  notes: CacheNote[];
}
const tokenChar = /[!#$%&'*+\-.^_`|~0-9A-Za-z]/;
const token = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const seconds = new Set([
  "max-age",
  "s-maxage",
  "stale-while-revalidate",
  "stale-if-error",
]);
const flags = new Set([
  "public",
  "no-store",
  "must-revalidate",
  "proxy-revalidate",
  "immutable",
  "must-understand",
]);
const fields = new Set(["private", "no-cache"]);

// Parse a response field value. Quotes are scanned before comma splitting so
// qualified no-cache/private and extension values remain one directive.
export function analyzeCacheControl(input: string): CacheControlResult {
  if (input.length > CACHE_CONTROL_MAX_INPUT)
    throw new CacheControlError("inputLimit");
  let cursor = 0;
  const fail = (code: CacheControlErrorCode): never => {
    throw new CacheControlError(code, cursor + 1);
  };
  const whitespace = () => {
    while (input[cursor] === " " || input[cursor] === "\t") cursor++;
  };
  whitespace();
  if (input.slice(cursor, cursor + 14).toLowerCase() === "cache-control:")
    cursor += 14;
  const readToken = () => {
    const start = cursor;
    while (cursor < input.length && tokenChar.test(input[cursor])) cursor++;
    if (start === cursor) fail("syntax");
    return input.slice(start, cursor);
  };
  const directives: CacheDirective[] = [];
  while (cursor < input.length) {
    whitespace();
    // RFC list syntax permits empty elements; don't invent directives for them.
    if (input[cursor] === ",") {
      cursor++;
      continue;
    }
    if (cursor === input.length) break;
    if (directives.length === CACHE_CONTROL_MAX_DIRECTIVES)
      fail("directiveLimit");
    const name = readToken().toLowerCase();
    whitespace();
    let value: string | null = null;
    let quoted = false;
    if (input[cursor] === "=") {
      cursor++;
      whitespace();
      if (input[cursor] === '"') {
        quoted = true;
        cursor++;
        value = "";
        while (cursor < input.length && input[cursor] !== '"') {
          const escaped = input[cursor] === "\\";
          if (escaped) cursor++;
          if (cursor >= input.length) fail("syntax");
          const char = input.charCodeAt(cursor);
          if (!(
            char === 9 ||
            (char >= 32 && char <= 126) ||
            (char >= 128 && char <= 255)
          ))
            fail("syntax");
          value += input[cursor++];
        }
        if (input[cursor] !== '"') fail("syntax");
        cursor++;
      } else value = readToken();
    }
    if (seconds.has(name) && (value === null || !/^[0-9]+$/.test(value)))
      fail("seconds");
    if (flags.has(name) && value !== null) fail("flagValue");
    if (
      fields.has(name) &&
      value !== null &&
      (!quoted ||
        !value
          .split(",")
          .every((field) => token.test(field.replace(/^[ \t]+|[ \t]+$/g, ""))))
    )
      fail("fieldNames");
    directives.push({ name, value, quoted });
    whitespace();
    if (cursor < input.length && input[cursor] !== ",") fail("syntax");
  }
  if (!directives.length) throw new CacheControlError("empty");
  const byName = new Map<string, CacheDirective[]>();
  for (const directive of directives) {
    const group = byName.get(directive.name) ?? [];
    group.push(directive);
    byName.set(directive.name, group);
  }
  const lifetime = (name: string): string | null => {
    const matches = byName.get(name);
    if (!matches) return null;
    if (matches.length > 1) return "ambiguous";
    return matches[0].value!.replace(/^0+(?=\d)/, "");
  };
  const notes: CacheNote[] = [];
  const duplicates = [...byName]
    .filter(([, values]) => values.length > 1)
    .map(([name]) => name);
  if (duplicates.length)
    notes.push({ code: "duplicate", names: duplicates.join(", ") });
  if (byName.has("private") && byName.has("public"))
    notes.push({ code: "conflict" });
  for (const name of [
    "no-store",
    "no-cache",
    "private",
    "public",
    "must-revalidate",
    "proxy-revalidate",
    "s-maxage",
    "immutable",
    "stale-while-revalidate",
    "stale-if-error",
    "must-understand",
  ]) {
    if (!byName.has(name)) continue;
    if (name === "private" || name === "no-cache") {
      if (byName.get(name)!.some((d) => d.value === null))
        notes.push({ code: name });
      if (byName.get(name)!.some((d) => d.value !== null))
        notes.push({ code: `${name}-fields` });
    } else notes.push({ code: name });
  }
  const unknown = [...byName.keys()].filter(
    (name) => !seconds.has(name) && !flags.has(name) && !fields.has(name),
  );
  if (unknown.length)
    notes.push({ code: "unknown", names: unknown.join(", ") });
  return {
    directives,
    normalized: directives
      .map(
        ({ name, value, quoted }) =>
          name +
          (value === null
            ? ""
            : "=" +
              (quoted ? '"' + value.replace(/["\\]/g, "\\$&") + '"' : value)),
      )
      .join(", "),
    browser: lifetime("max-age"),
    shared: byName.has("s-maxage") ? lifetime("s-maxage") : lifetime("max-age"),
    notes,
  };
}
