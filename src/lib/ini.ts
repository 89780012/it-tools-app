export const INI_MAX_INPUT = 100_000;
export const INI_MAX_ENTRIES = 5_000;
export type IniOperation = "toJson" | "toIni";
export class IniError extends Error {
  constructor(
    public code:
      | "empty"
      | "inputLimit"
      | "entryLimit"
      | "syntax"
      | "duplicate"
      | "invalidJson"
      | "shape"
      | "name",
    public line = 0,
  ) {
    super(code);
    this.name = "IniError";
  }
}
type Config = Record<string, string | Record<string, string>>;
const dictionary = <T>() => Object.create(null) as Record<string, T>;
// Names are literal, case-sensitive identifiers. Dots never create nesting.
function validName(name: string) {
  return (
    name.length > 0 &&
    name === name.trim() &&
    !/[\x00-\x1f\x7f\[\]=";#]/.test(name)
  );
}
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function convertIni(source: string, operation: IniOperation) {
  if (source.length > INI_MAX_INPUT) throw new IniError("inputLimit");
  if (!source.trim()) throw new IniError("empty");
  let entries = 0;
  const count = () => {
    if (++entries > INI_MAX_ENTRIES) throw new IniError("entryLimit");
  };
  if (operation === "toJson") {
    const root: Config = dictionary();
    let current: Record<string, unknown> = root;
    const lines = source.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
    lines.forEach((raw, index) => {
      const line = index + 1;
      const text = raw.trim();
      if (!text || /^[;#]/.test(text)) return;
      if (text.startsWith("[")) {
        if (!text.endsWith("]")) throw new IniError("syntax", line);
        const name = text.slice(1, -1).trim();
        if (!validName(name)) throw new IniError("name", line);
        if (Object.hasOwn(root, name)) throw new IniError("duplicate", line);
        count();
        const section = dictionary<string>();
        root[name] = section;
        current = section;
        return;
      }
      const equals = text.indexOf("=");
      if (equals < 0) throw new IniError("syntax", line);
      const key = text.slice(0, equals).trim();
      if (!validName(key)) throw new IniError("name", line);
      if (Object.hasOwn(current, key)) throw new IniError("duplicate", line);
      let value = text.slice(equals + 1).trim();
      if (value.startsWith('"')) {
        try {
          const parsed: unknown = JSON.parse(value);
          if (typeof parsed !== "string") throw new Error();
          value = parsed;
        } catch {
          throw new IniError("syntax", line);
        }
      } else if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) {
        throw new IniError("syntax", line);
      }
      count();
      current[key] = value;
    });
    return { output: JSON.stringify(root, null, 2), entries };
  }

  // Validate depth before JSON.parse; only root and section objects are supported.
  let depth = 0,
    quoted = false,
    escaped = false;
  for (const char of source) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{" || char === "[") {
      if (++depth > 2) throw new IniError("shape");
    } else if (char === "}" || char === "]") depth--;
  }
  let root: unknown;
  try {
    root = JSON.parse(source);
  } catch {
    throw new IniError("invalidJson");
  }
  // Scan after syntax validation, including duplicate keys with equal values and
  // different escape spellings. JSON.parse alone silently overwrites them.
  const scopes: Set<string>[] = [];
  for (const match of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    const token = match[0];
    if (token === "{" || token === "[") scopes.push(new Set());
    else if (token === "}" || token === "]") scopes.pop();
    else if (/^[\x20\t\r\n]*:/.test(source.slice(match.index + token.length))) {
      const keys = scopes.at(-1)!;
      const key = JSON.parse(token) as string;
      if (keys.has(key)) throw new IniError("duplicate");
      keys.add(key);
    }
  }
  if (!object(root)) throw new IniError("shape");
  const globals: string[] = [],
    sections: string[] = [];
  for (const [key, value] of Object.entries(root)) {
    if (!validName(key)) throw new IniError("name");
    count();
    if (typeof value === "string")
      globals.push(`${key}=${JSON.stringify(value)}`);
    else if (object(value)) {
      const lines = [`[${key}]`];
      for (const [name, text] of Object.entries(value)) {
        if (!validName(name)) throw new IniError("name");
        if (typeof text !== "string") throw new IniError("shape");
        count();
        lines.push(`${name}=${JSON.stringify(text)}`);
      }
      sections.push(lines.join("\n"));
    } else throw new IniError("shape");
  }
  // Globals must precede every section, regardless of JSON property order.
  const output = [globals.join("\n"), ...sections].filter(Boolean).join("\n\n");
  return { output: output ? output + "\n" : ";\n", entries };
}

export const INI_EXAMPLE =
  '; Application configuration\nname=Demo\nenabled=true\n\n[server]\nhost=localhost\nport=8080\npath=C:\\apps\\demo\nmessage="Hello \\u4e16\\u754c 🌍"\n';
