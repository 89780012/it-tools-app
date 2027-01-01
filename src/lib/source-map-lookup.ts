const base64Digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const sourceMapSize = 2 * 1024 * 1024
const previewWidth = 500

type ErrorCode = 'empty' | 'size' | 'json' | 'version' | 'indexed' | 'structure' | 'mapping' | 'position' | 'fileSize' | 'fileRead'
type InputField = 'map' | 'line' | 'column' | 'file'
type Position = { line: number; column: number }
type OriginalPosition = Position & { source: string | null; sourceRoot: string | null; name: string | null }

export type SourceMapReport = {
  generated: Position & { file: string | null; segmentColumn: number | null }
  original: OriginalPosition | null
}

export class SourceMapError extends Error {
  constructor(readonly code: ErrorCode, readonly field: InputField = 'map', readonly mappingLine?: number) {
    super(code)
  }
}

export const sourceMapExample = JSON.stringify({
  version: 3,
  file: 'app.min.js',
  sourceRoot: '../',
  sources: ['src/app.ts'],
  names: ['greet'],
  mappings: 'AACEA,MAAK;AACP',
  sourcesContent: ['export function run() {\n  greet("IT Tools")\n}\n'],
}, null, 2)

export async function readSourceMapFile(file: File) {
  if (file.size > sourceMapSize) throw new SourceMapError('fileSize', 'file')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new SourceMapError('fileRead', 'file')
  }
}

function positivePosition(text: string, field: 'line' | 'column') {
  const value = text.trim()
  const position = /^\d+$/.test(value) ? Number(value) : 0
  if (!Number.isSafeInteger(position) || position < 1) throw new SourceMapError('position', field)
  return position
}

function isOptionalString(value: unknown): value is string | null | undefined {
  return value == null || typeof value === 'string'
}

function nullableStrings(value: unknown): value is (string | null)[] {
  return Array.isArray(value) && value.every(item => item === null || typeof item === 'string')
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function readSourceMap(text: string) {
  if (text.length > sourceMapSize) throw new SourceMapError('size')
  const json = text.trim()
  if (!json) throw new SourceMapError('empty')

  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new SourceMapError('json')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SourceMapError('structure')

  const { version, mappings, file, sourceRoot, sources, sourcesContent, names } = data as Record<string, unknown>
  if (version !== 3) throw new SourceMapError('version')
  if ('sections' in data) throw new SourceMapError('indexed')
  if (typeof mappings !== 'string' || !nullableStrings(sources) ||
    !isOptionalString(file) || !isOptionalString(sourceRoot) ||
    (sourcesContent != null && !nullableStrings(sourcesContent)) ||
    (names != null && !strings(names))) {
    throw new SourceMapError('structure')
  }
  return {
    mappings, file: file ?? null, sourceRoot: sourceRoot ?? null,
    sources, sourcesContent: sourcesContent ?? [], names: names ?? [],
  }
}

function decodeSegment(mappings: string, start: number, end: number, line: number) {
  const values: number[] = []
  let unsigned = 0
  let place = 1
  for (let index = start; index < end; index++) {
    const digit = base64Digits.indexOf(mappings[index])
    if (digit < 0 || place > 2 ** 30) throw new SourceMapError('mapping', 'map', line)
    unsigned += (digit & 31) * place
    if (digit >= 32) {
      place *= 32
      continue
    }
    if (unsigned > 0xffffffff || values.length === 5) throw new SourceMapError('mapping', 'map', line)
    const magnitude = Math.floor(unsigned / 2)
    // ECMA-426 uses the sign-only representation for the minimum signed 32-bit value.
    if (unsigned === 1) values.push(-0x80000000)
    else values.push(unsigned % 2 ? -magnitude : magnitude)
    unsigned = 0
    place = 1
  }
  if (place !== 1 || ![1, 4, 5].includes(values.length)) throw new SourceMapError('mapping', 'map', line)
  return values
}

type Match = { column: number; original: (Position & { sourceIndex: number; name: string | null }) | null }

function findMatch(map: ReturnType<typeof readSourceMap>, query: Position) {
  let line = 1
  let column = 0
  let sourceIndex = 0
  let originalLine = 0
  let originalColumn = 0
  let nameIndex = 0
  let match: Match | undefined

  let start = 0
  for (let end = 0; end <= map.mappings.length; end++) {
    const separator = map.mappings[end]
    if (separator !== ',' && separator !== ';' && separator !== undefined) continue

    if (start < end) {
      const [columnDelta, sourceDelta, lineDelta, originalColumnDelta, nameDelta] = decodeSegment(map.mappings, start, end, line)
      column += columnDelta
      if (column < 0) throw new SourceMapError('mapping', 'map', line)
      if (sourceDelta !== undefined) {
        sourceIndex += sourceDelta
        originalLine += lineDelta
        originalColumn += originalColumnDelta
        if (sourceIndex < 0 || sourceIndex >= map.sources.length || originalLine < 0 || originalColumn < 0) {
          throw new SourceMapError('mapping', 'map', line)
        }
      }
      if (nameDelta !== undefined) {
        nameIndex += nameDelta
        if (nameIndex < 0 || nameIndex >= map.names.length) throw new SourceMapError('mapping', 'map', line)
      }

      const segmentColumn = column + 1
      if (line === query.line && segmentColumn <= query.column &&
        (!match || segmentColumn > match.column ||
          (segmentColumn === match.column && !match.original && sourceDelta !== undefined))) {
        match = {
          column: segmentColumn,
          original: sourceDelta === undefined ? null : {
            sourceIndex, line: originalLine + 1, column: originalColumn + 1,
            name: nameDelta === undefined ? null : map.names[nameIndex],
          },
        }
      }
    } else if (separator === ',' || map.mappings[start - 1] === ',') {
      throw new SourceMapError('mapping', 'map', line)
    }

    if (separator === ';') {
      line++
      // Source, original positions and name deltas carry across generated lines.
      column = 0
    }
    start = end + 1
  }
  return match
}

function sourceExcerpt(content: string | null | undefined, { line, column }: Position) {
  if (content == null) return null
  const newline = /\r\n?|\n|\u2028|\u2029/g
  for (let index = 1; index < line; index++) {
    if (!newline.exec(content)) return null
  }
  const start = newline.lastIndex
  const end = newline.exec(content)?.index ?? content.length
  const offset = Math.max(0, Math.min(column - 1 - previewWidth / 2, end - start - previewWidth))
  const rangeEnd = Math.min(start + offset + previewWidth, end)
  const text = content.slice(start + offset, rangeEnd).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, '')
  return `${offset ? '…' : ''}${text}${rangeEnd < end ? '…' : ''}`
}

export function lookupSourceMap(text: string, line: string, column: string): { report: SourceMapReport; excerpt: string | null } {
  const generated = { line: positivePosition(line, 'line'), column: positivePosition(column, 'column') }
  const map = readSourceMap(text)
  const match = findMatch(map, generated)
  const original = match?.original
  return {
    report: {
      generated: { ...generated, file: map.file, segmentColumn: match?.column ?? null },
      original: original ? {
        source: map.sources[original.sourceIndex], sourceRoot: map.sourceRoot,
        line: original.line, column: original.column, name: original.name,
      } : null,
    },
    excerpt: original ? sourceExcerpt(map.sourcesContent[original.sourceIndex], original) : null,
  }
}
