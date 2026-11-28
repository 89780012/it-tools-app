import { isLosslessNumber, parse } from "lossless-json";

export const FLATTEN_MAX_INPUT = 500_000;
export const FLATTEN_MAX_DEPTH = 64;
export const FLATTEN_MAX_PATH = 4_096;
export const FLATTEN_MAX_OUTPUT = 5_000_000;
export type FlattenMode = "flatten" | "unflatten";
export type FlattenIndent = "2" | "4" | "compact";
type ErrorCode =
  | "empty"
  | "invalidJson"
  | "duplicateKey"
  | "inputLimit"
  | "depthLimit"
  | "pathLimit"
  | "outputLimit"
  | "invalidMap"
  | "invalidPointer"
  | "invalidLeaf"
  | "conflict";
export class JsonFlattenError extends Error {
  constructor(
    public code: ErrorCode,
    public path = "",
  ) {
    super(code);
    this.name = "JsonFlattenError";
  }
}
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  !isLosslessNumber(value);

function read(source: string): unknown {
  if (source.length > FLATTEN_MAX_INPUT)
    throw new JsonFlattenError("inputLimit");
  if (/^[\x20\t\r\n]*$/.test(source)) throw new JsonFlattenError("empty");
  let depth = 0,
    quoted = false,
    escaped = false;
  for (const char of source) {
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "[" || char === "{") {
      if (++depth > FLATTEN_MAX_DEPTH) throw new JsonFlattenError("depthLimit");
    } else if (char === "]" || char === "}") depth--;
  }
  try {
    const value = parse(source, null, {
      onDuplicateKey: () => {
        throw new JsonFlattenError("duplicateKey");
      },
    });
    // The parser accepts equal-value duplicates; reject those as well.
    const scopes: (Set<string> | null)[] = [];
    for (const match of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
      const token = match[0];
      if (token === "{") scopes.push(new Set());
      else if (token === "[") scopes.push(null);
      else if (token === "}" || token === "]") scopes.pop();
      else {
        let next = match.index + token.length;
        while (next < source.length && /[\x20\t\r\n]/.test(source[next]))
          next++;
        if (source[next] !== ":") continue;
        const key = JSON.parse(token) as string;
        const keys = scopes.at(-1)!;
        if (keys.has(key)) throw new JsonFlattenError("duplicateKey");
        keys.add(key);
      }
    }
    return value;
  } catch (caught) {
    if (caught instanceof JsonFlattenError) throw caught;
    throw new JsonFlattenError("invalidJson");
  }
}

function flatten(value: unknown): Record<string, unknown> {
  const result: Record<string, unknown> = Object.create(null);
  let pathUnits = 0;
  function visit(current: unknown, path: string) {
    if (path.length > FLATTEN_MAX_PATH) throw new JsonFlattenError("pathLimit");
    if (object(current) && Object.keys(current).length) {
      for (const [key, entry] of Object.entries(current))
        visit(entry, `${path}/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`);
    } else {
      pathUnits += JSON.stringify(path).length;
      if (pathUnits > FLATTEN_MAX_OUTPUT)
        throw new JsonFlattenError("outputLimit");
      result[path] = current;
    }
  }
  visit(value, "");
  return result;
}
interface Node {
  children: Map<string, Node>;
  terminal: boolean;
  value?: unknown;
}
const node = (): Node => ({ children: new Map(), terminal: false });
function unflatten(value: unknown): unknown {
  if (!object(value)) throw new JsonFlattenError("invalidMap");
  const root = node();
  for (const [path, entry] of Object.entries(value)) {
    if (path.length > FLATTEN_MAX_PATH) throw new JsonFlattenError("pathLimit");
    if ((path !== "" && !path.startsWith("/")) || /~(?:[^01]|$)/.test(path))
      throw new JsonFlattenError("invalidPointer", path);
    if (object(entry) && Object.keys(entry).length)
      throw new JsonFlattenError("invalidLeaf", path);
    const tokens =
      path === ""
        ? []
        : path
            .slice(1)
            .split("/")
            .map((token) =>
              token.replace(/~[01]/g, (escape) =>
                escape === "~1" ? "/" : "~",
              ),
            );
    if (tokens.length > FLATTEN_MAX_DEPTH)
      throw new JsonFlattenError("depthLimit");
    let current = root;
    for (const token of tokens) {
      if (current.terminal) throw new JsonFlattenError("conflict", path);
      if (!current.children.has(token)) current.children.set(token, node());
      current = current.children.get(token)!;
    }
    if (current.terminal || current.children.size)
      throw new JsonFlattenError("conflict", path);
    current.terminal = true;
    current.value = entry;
  }
  function materialize(current: Node): unknown {
    if (current.terminal) return current.value;
    const result: Record<string, unknown> = Object.create(null);
    for (const [key, child] of current.children)
      result[key] = materialize(child);
    return result;
  }
  return materialize(root);
}

// Bound output as it is written, including indentation and expanded paths.
function format(value: unknown, indent: FlattenIndent): string {
  const unit = indent === "compact" ? "" : " ".repeat(Number(indent));
  const parts: string[] = [];
  let length = 0;
  function write(text: string) {
    length += text.length;
    if (length > FLATTEN_MAX_OUTPUT) throw new JsonFlattenError("outputLimit");
    parts.push(text);
  }
  function emit(current: unknown, depth: number) {
    if (isLosslessNumber(current)) return write(current.value);
    if (current === null || typeof current !== "object")
      return write(JSON.stringify(current));
    if (depth >= FLATTEN_MAX_DEPTH) throw new JsonFlattenError("depthLimit");
    const array = Array.isArray(current);
    const entries = Object.entries(current);
    write(array ? "[" : "{");
    entries.forEach(([key, entry], index) => {
      if (index) write(",");
      if (unit) write("\n" + unit.repeat(depth + 1));
      if (!array) write(JSON.stringify(key) + (unit ? ": " : ":"));
      emit(entry, depth + 1);
    });
    if (entries.length && unit) write("\n" + unit.repeat(depth));
    write(array ? "]" : "}");
  }
  emit(value, 0);
  return parts.join("");
}

/** Object-only flattening preserves arrays as complete values, so numeric object
 * keys and array indexes never become ambiguous during reconstruction. */
export function transformJsonFlatten(
  source: string,
  mode: FlattenMode,
  indent: FlattenIndent = "2",
) {
  const value = read(source);
  const result = mode === "flatten" ? flatten(value) : unflatten(value);
  return {
    output: format(result, indent),
    entries: Object.keys(
      mode === "flatten"
        ? (result as Record<string, unknown>)
        : (value as Record<string, unknown>),
    ).length,
  };
}
