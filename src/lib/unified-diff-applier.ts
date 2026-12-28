import { noFinalNewlineMarker, splitDiffLines, unifiedHunkHeader } from './developer-diff'

export const unifiedDiffTextLimit = 250_000
export const unifiedDiffExample = {
  source: 'port=8080\nworkers=2\nmode=production\n',
  patch: '--- a/app.conf\n+++ b/app.conf\n@@ -1,3 +1,4 @@\n port=8080\n-workers=2\n+workers=4\n mode=production\n+log_level=info\n',
}

type ApplyError =
  | { code: 'sourceLimit' | 'patchLimit' | 'empty' }
  | { code: 'headers' | 'format' | 'range' | 'newline'; line: number }
  | { code: 'mismatch'; line: number; sourceLine: number }

type ApplyResult =
  | { ok: false; issue: ApplyError }
  | { ok: true; text: string; hunks: number; added: number; removed: number }

function failure(issue: ApplyError): ApplyResult {
  return { ok: false, issue }
}

function normalizeLineEndings(text: string) {
  return text.replace(/\r\n?/g, '\n')
}

function hasFileName(line: string | undefined, prefix: string) {
  if (!line?.startsWith(prefix)) return false
  const [name] = line.slice(prefix.length).split('\t', 1)
  return Boolean(name.trim()) && name !== '/dev/null' && name !== '"/dev/null"'
}

export function applyUnifiedDiff(source: string, patch: string): ApplyResult {
  if (source.length > unifiedDiffTextLimit) return failure({ code: 'sourceLimit' })
  if (patch.length > unifiedDiffTextLimit) return failure({ code: 'patchLimit' })
  if (!patch.trim()) return failure({ code: 'empty' })

  const original = splitDiffLines(normalizeLineEndings(source))
  const lines = normalizeLineEndings(patch).replace(/^\uFEFF/, '').split('\n')
  // Drop the split sentinel only. A blank context line still needs its space prefix.
  if (lines.at(-1) === '') lines.pop()

  let cursor = 0
  if (lines[cursor].startsWith('diff --git ')) {
    cursor++
    if (/^index [0-9a-f]+\.\.[0-9a-f]+(?: [0-7]{6})?$/.test(lines[cursor] ?? '')) cursor++
  }
  if (!hasFileName(lines[cursor], '--- ')) return failure({ code: 'headers', line: cursor + 1 })
  cursor++
  if (!hasFileName(lines[cursor], '+++ ')) return failure({ code: 'headers', line: cursor + 1 })
  cursor++
  if (cursor === lines.length) return failure({ code: 'format', line: cursor + 1 })

  let sourceCursor = 0
  let hunks = 0
  let added = 0
  let removed = 0
  const output: string[] = []
  let unterminated: { position: number; line: number } | undefined

  function append(text: string, line: number) {
    output.push(text)
    if (!text.endsWith('\n')) unterminated ??= { position: output.length, line }
  }

  function copyUnchanged(end: number, line: number) {
    while (sourceCursor < end) append(original[sourceCursor++], line)
  }

  while (cursor < lines.length) {
    const headerLine = cursor + 1
    const header = unifiedHunkHeader.exec(lines[cursor++])
    if (!header) return failure({ code: 'format', line: headerLine })
    const oldStart = Number(header[1])
    const newStart = Number(header[3])
    let oldCount = Number(header[2] ?? 1)
    let newCount = Number(header[4] ?? 1)
    // A zero-length range is positioned after the line named in the header.
    const oldIndex = oldCount === 0 ? oldStart : oldStart - 1
    const newIndex = newCount === 0 ? newStart : newStart - 1
    if (![oldStart, newStart, oldCount, newCount].every(Number.isSafeInteger) ||
        oldIndex < sourceCursor || oldCount > original.length - oldIndex ||
        newIndex !== output.length + oldIndex - sourceCursor) {
      return failure({ code: 'range', line: headerLine })
    }

    copyUnchanged(oldIndex, headerLine)
    const changesBefore = added + removed
    while (oldCount > 0 || newCount > 0) {
      const line = cursor + 1
      const entry = lines[cursor++]
      const kind = entry?.[0]
      if (kind !== ' ' && kind !== '+' && kind !== '-') return failure({ code: 'format', line })
      const readsSource = kind !== '+'
      const writesOutput = kind !== '-'
      if ((readsSource && oldCount === 0) || (writesOutput && newCount === 0)) {
        return failure({ code: 'format', line })
      }

      const hasMarker = lines[cursor] === noFinalNewlineMarker
      if (hasMarker) cursor++
      const text = entry.slice(1) + (hasMarker ? '' : '\n')
      if (!text) return failure({ code: 'newline', line: line + 1 })
      if (readsSource) {
        if (original[sourceCursor] !== text) {
          return failure({ code: 'mismatch', line, sourceLine: sourceCursor + 1 })
        }
        sourceCursor++
        oldCount--
      }
      if (writesOutput) {
        append(text, hasMarker ? line + 1 : line)
        newCount--
      }
      if (kind === '+') added++
      if (kind === '-') removed++
    }
    if (added + removed === changesBefore) return failure({ code: 'format', line: headerLine })
    hunks++
  }

  copyUnchanged(original.length, lines.length)
  if (unterminated && unterminated.position < output.length) {
    return failure({ code: 'newline', line: unterminated.line })
  }
  return { ok: true, text: output.join(''), hunks, added, removed }
}
