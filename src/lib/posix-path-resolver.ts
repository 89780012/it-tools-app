export type PathErrorCode = 'limit' | 'characters' | 'baseAbsolute' | 'empty' | 'lines' | 'pathLength'
export class PosixPathError extends Error {
  constructor(public code: PathErrorCode, public field: 'base' | 'paths', public line = 0) {
    super(code); this.name = 'PosixPathError'
  }
}

function validText(value: string) {
  if (/[\x00-\x1f\x7f]/.test(value)) return false
  for (const char of value) {
    const cp = char.codePointAt(0)!
    if (cp >= 0xd800 && cp <= 0xdfff) return false
  }
  return true
}

function normalize(path: string): string[] {
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return parts
}

/** Lexical POSIX paths only: no filesystem, symlink, shell or URL interpretation. */
export function resolvePosixPaths(base: string, input: string) {
  if (base.length > 4096) throw new PosixPathError('limit', 'base')
  if (!validText(base)) throw new PosixPathError('characters', 'base')
  if (!base.startsWith('/')) throw new PosixPathError('baseAbsolute', 'base')
  if (input.length > 20000) throw new PosixPathError('limit', 'paths')
  const lines = input.replace(/\r\n/g, '\n').split('\n')
  if (lines.length > 100) throw new PosixPathError('lines', 'paths')
  const baseParts = normalize(base), normalizedBase = '/' + baseParts.join('/')
  const paths = lines.flatMap((original, index) => {
    if (original === '') return []
    const line = index + 1
    if (original.length > 4096) throw new PosixPathError('pathLength', 'paths', line)
    if (!validText(original)) throw new PosixPathError('characters', 'paths', line)
    const parts = normalize(original.startsWith('/') ? original : normalizedBase + '/' + original)
    let common = 0
    while (common < baseParts.length && common < parts.length && baseParts[common] === parts[common]) common++
    const relative = [...Array<string>(baseParts.length - common).fill('..'), ...parts.slice(common)].join('/') || '.'
    return [{ original, absolute: '/' + parts.join('/'), relative }]
  })
  if (!paths.length) throw new PosixPathError('empty', 'paths')
  return { base: normalizedBase, paths }
}
