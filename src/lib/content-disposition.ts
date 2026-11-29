export const DISPOSITION_MAX_INPUT = 16384;
export const DISPOSITION_MAX_PARAMETERS = 64;
export type DispositionErrorCode =
  | "empty"
  | "inputLimit"
  | "syntax"
  | "duplicate"
  | "parameterLimit"
  | "extended"
  | "charset"
  | "encoding"
  | "control";
export class DispositionError extends Error {
  constructor(public code: DispositionErrorCode) {
    super(code);
  }
}
export interface DispositionResult {
  disposition: string;
  filename: string | null;
  filenameSource: "filename" | "filename*" | null;
  charset: string | null;
  language: string | null;
  parameters: { name: string; value: string }[];
}
const tokenChar = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]$/;
const attrChar = /^[!#$&+\-.^_`|~0-9A-Za-z]$/;
const fail = (code: DispositionErrorCode): never => {
  throw new DispositionError(code);
};

function decodeExtended(value: string) {
  const match = /^([^']*)'([^']*)'(.*)$/.exec(value);
  if (!match || !/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$|^$/.test(match[2]))
    fail("extended");
  const [, charset, language, encoded] = match!;
  const normalized = charset.toLowerCase();
  if (normalized !== "utf-8" && normalized !== "iso-8859-1") fail("charset");
  const bytes: number[] = [];
  for (let index = 0; index < encoded.length; index++) {
    const character = encoded[index];
    if (character === "%") {
      const hex = encoded.slice(index + 1, index + 3);
      if (!/^[0-9A-Fa-f]{2}$/.test(hex)) fail("extended");
      bytes.push(parseInt(hex, 16));
      index += 2;
    } else {
      if (!attrChar.test(character)) fail("extended");
      bytes.push(character.charCodeAt(0));
    }
  }
  let decoded: string;
  if (normalized === "iso-8859-1") {
    // TextDecoder('iso-8859-1') actually uses Windows-1252 in browsers.
    decoded = bytes.map((byte) => String.fromCharCode(byte)).join("");
  } else {
    try {
      decoded = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(new Uint8Array(bytes));
    } catch {
      return fail("encoding");
    }
  }
  return { decoded, charset: normalized, language };
}

/** Parse one RFC 6266 response field, without browser recovery heuristics. */
export function parseContentDisposition(input: string): DispositionResult {
  if (input.length > DISPOSITION_MAX_INPUT) fail("inputLimit");
  if (/[\x00-\x08\x0A-\x1F\x7F]/.test(input)) fail("control");
  let text = input.replace(/^[ \t]+|[ \t]+$/g, "");
  if (!text) fail("empty");
  text = text.replace(/^content-disposition[ \t]*:[ \t]*/i, "");
  let index = 0;
  const whitespace = () => {
    while (text[index] === " " || text[index] === "\t") index++;
  };
  const token = () => {
    const start = index;
    while (index < text.length && tokenChar.test(text[index])) index++;
    if (index === start) fail("syntax");
    return text.slice(start, index);
  };
  const disposition = token().toLowerCase();
  const parameters: DispositionResult["parameters"] = [];
  const seen = new Set<string>();
  let extended: ReturnType<typeof decodeExtended> | undefined;
  let fallback: string | undefined;
  whitespace();
  while (index < text.length) {
    if (text[index++] !== ";") fail("syntax");
    whitespace();
    const name = token().toLowerCase();
    if (seen.has(name)) fail("duplicate");
    seen.add(name);
    if (seen.size > DISPOSITION_MAX_PARAMETERS) fail("parameterLimit");
    whitespace();
    if (text[index++] !== "=") fail("syntax");
    whitespace();
    const quoted = text[index] === '"';
    let value = "";
    if (quoted) {
      index++;
      let closed = false;
      while (index < text.length) {
        let character = text[index++];
        if (character === '"') {
          closed = true;
          break;
        }
        if (character === "\\") {
          if (index === text.length) fail("syntax");
          character = text[index++];
        }
        // RFC quoted-string permits HTAB, SP, visible ASCII and obs-text.
        const code = character.charCodeAt(0);
        if (code !== 9 && (code < 32 || code > 255 || code === 127))
          fail("syntax");
        value += character;
      }
      if (!closed) fail("syntax");
    } else value = token();
    if (name === "filename*") {
      if (quoted) fail("extended");
      extended = decodeExtended(value);
    }
    if (name === "filename") fallback = value;
    parameters.push({ name, value });
    whitespace();
  }
  // Validate both filename forms, including a fallback overridden by filename*.
  if (
    [fallback, extended?.decoded].some(
      (value) => value !== undefined && /[\x00-\x1F\x7F-\x9F]/.test(value),
    )
  )
    fail("control");
  return {
    disposition,
    filename: extended ? extended.decoded : (fallback ?? null),
    filenameSource: extended
      ? "filename*"
      : fallback !== undefined
        ? "filename"
        : null,
    charset: extended?.charset ?? null,
    language: extended?.language ?? null,
    parameters,
  };
}

export const DISPOSITION_EXAMPLE = `Content-Disposition: attachment; filename="report-2026.pdf"; filename*=UTF-8'zh'%E6%8A%A5%E5%91%8A-2026.pdf`;
