export const HTTP_HEADERS_MAX_INPUT = 100_000;
export const HTTP_HEADERS_MAX_FIELDS = 2_000;

export const HTTP_HEADERS_EXAMPLE = `HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: private, max-age=0
Set-Cookie: session=demo; Path=/; HttpOnly
Set-Cookie: theme=dark; Path=/
X-Request-ID: example:123
X-Empty:
`;

export type HeaderFormat = "ordered" | "grouped";
export type HeaderErrorCode =
  | "empty"
  | "inputLimit"
  | "fieldLimit"
  | "control"
  | "folded"
  | "syntax"
  | "extraContent";

export class HttpHeadersError extends Error {
  constructor(
    public code: HeaderErrorCode,
    public line = 0,
  ) {
    super(code);
    this.name = "HttpHeadersError";
  }
}

export interface ParsedHttpHeaders {
  startLine: string | null;
  headers: { name: string; value: string }[];
  uniqueNames: number;
}

const token = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const version = "HTTP/(?:1\\.[01]|[23](?:\\.0)?)";
const responseLine = new RegExp(`^${version} [1-5][0-9]{2}(?: [^\\r\\n]*)?$`);
const requestLine = new RegExp(`^([^ ]+) ([^\\x00-\\x20\\x7f]+) ${version}$`);

export function isHttpToken(value: string): boolean {
  return token.test(value);
}

export function trimHttpWhitespace(value: string): string {
  // Scan each edge once, even when an internal whitespace run is very long.
  let from = 0;
  let to = value.length;
  while (from < to && (value[from] === " " || value[from] === "\t")) from++;
  while (to > from && (value[to - 1] === " " || value[to - 1] === "\t")) to--;
  return value.slice(from, to);
}

/** Parse a single pasted header block, without interpreting field semantics. */
export function parseHttpHeaders(input: string): ParsedHttpHeaders {
  if (input.length > HTTP_HEADERS_MAX_INPUT)
    throw new HttpHeadersError("inputLimit");
  if (!input.trim()) throw new HttpHeadersError("empty");
  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const headers: ParsedHttpHeaders["headers"] = [];
  const names = new Set<string>();
  let startLine: string | null = null;
  let ended = false;

  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const line = i + 1;
    if (/[\x00-\x08\x0b-\x1f\x7f]/.test(text))
      throw new HttpHeadersError("control", line);
    if (text === "") {
      ended = true;
      continue;
    }
    if (ended) throw new HttpHeadersError("extraContent", line);
    if (/^[ \t]/.test(text)) throw new HttpHeadersError("folded", line);
    if (i === 0) {
      const request = text.match(requestLine);
      if (responseLine.test(text) || (request && isHttpToken(request[1]))) {
        startLine = text;
        continue;
      }
    }
    const colon = text.indexOf(":");
    const name = text.slice(0, colon);
    if (colon <= 0 || !isHttpToken(name))
      throw new HttpHeadersError("syntax", line);
    if (headers.length === HTTP_HEADERS_MAX_FIELDS)
      throw new HttpHeadersError("fieldLimit", line);
    headers.push({
      name,
      value: trimHttpWhitespace(text.slice(colon + 1)),
    });
    names.add(name.toLowerCase());
  }
  return { startLine, headers, uniqueNames: names.size };
}

export function formatHttpHeaders(
  result: ParsedHttpHeaders,
  format: HeaderFormat,
): string {
  if (format === "ordered") {
    return JSON.stringify(
      { startLine: result.startLine, headers: result.headers },
      null,
      2,
    );
  }
  // A null-prototype dictionary keeps names such as __proto__ as ordinary data.
  const grouped = Object.create(null) as Record<string, string[]>;
  for (const { name, value } of result.headers) {
    const key = name.toLowerCase();
    (grouped[key] ??= []).push(value);
  }
  return JSON.stringify(
    { startLine: result.startLine, headers: grouped },
    null,
    2,
  );
}
