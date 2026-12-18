export const patchTextLimit = 500_000
export const patchFileLimit = 1_000

type PatchStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'copied'
type PatchFile = {
  oldPath: string | null
  newPath: string | null
  status: PatchStatus
  binary: boolean
  hunks: number
  additions: number | null
  deletions: number | null
}

export type PatchReport = {
  fileCount: number
  binaryFiles: number
  additions: number
  deletions: number
  files: PatchFile[]
}

type PatchIssue =
  | { code: 'empty' | 'length' | 'files' }
  | { code: 'format' | 'unsupported' | 'path' | 'hunk'; line: number }

class PatchError extends Error {
  constructor(readonly issue: PatchIssue) {
    super(issue.code)
  }
}

function fail(code: 'format' | 'unsupported' | 'path' | 'hunk', index: number): never {
  throw new PatchError({ code, line: index + 1 })
}

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const escapes = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, '"': 34, '\\': 92 }

function readPath(raw: string, index: number): string {
  if (!raw) fail('path', index)
  if (!raw.startsWith('"')) {
    if (/[\x00-\x1f\x7f"\\]/.test(raw)) fail('path', index)
    return raw
  }
  // Git quotes special characters and can quote each UTF-8 byte as octal.
  const quoted = /^"((?:[^"\\\x00-\x1f\x7f]|\\(?:[abtnvfr"\\]|[0-3][0-7]{2}))+)"$/.exec(raw)
  if (!quoted) fail('path', index)
  const bytes: number[] = []
  for (const part of quoted[1].matchAll(/[^\\]+|\\([0-3][0-7]{2}|.)/g)) {
    const escape = part[1]
    if (escape) {
      bytes.push(escape.length === 3 ? Number.parseInt(escape, 8) : escapes[escape as keyof typeof escapes])
    } else {
      for (const byte of encoder.encode(part[0])) bytes.push(byte)
    }
  }
  if (bytes.includes(0)) fail('path', index)
  try {
    return decoder.decode(Uint8Array.from(bytes))
  } catch {
    return fail('path', index)
  }
}

function withPrefix(raw: string, prefix: string) {
  return raw.startsWith('"') ? `"${prefix}${raw.slice(1)}` : prefix + raw
}

function readPatchPath(raw: string, prefix: string, index: number) {
  const path = readPath(raw, index)
  if (!path.startsWith(prefix) || path.length === prefix.length) fail('path', index)
  return path.slice(prefix.length)
}

const hunkHeader = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$/
function countHunks(lines: string[], first: number, end: number) {
  let additions = 0
  let deletions = 0
  let hunks = 0
  let cursor = first

  while (cursor < end) {
    const headerIndex = cursor++
    const header = hunkHeader.exec(lines[headerIndex])
    if (!header || !header.slice(1).every(part => part === undefined || Number.isSafeInteger(Number(part)))) {
      fail('hunk', headerIndex)
    }
    let oldRemaining = Number(header[2] ?? 1)
    let newRemaining = Number(header[4] ?? 1)
    if ((Number(header[1]) === 0 && oldRemaining > 0) ||
        (Number(header[3]) === 0 && newRemaining > 0)) fail('hunk', headerIndex)
    const changesBefore = additions + deletions
    hunks++
    let canMark = false
    while (cursor < end && !lines[cursor].startsWith('@@')) {
      const line = lines[cursor]
      // The marker's text can be localized by Git.
      if (line.startsWith('\\ ') && line.length > 2 && canMark) {
        canMark = false
      } else {
        switch (line[0]) {
          case '+': additions++; newRemaining--; break
          case '-': deletions++; oldRemaining--; break
          case ' ': oldRemaining--; newRemaining--; break
          default: fail('hunk', cursor)
        }
        if (oldRemaining < 0 || newRemaining < 0) fail('hunk', cursor)
        canMark = true
      }
      cursor++
    }
    if (oldRemaining !== 0 || newRemaining !== 0 || additions + deletions === changesBefore) fail('hunk', headerIndex)
  }
  return { additions, deletions, hunks }
}

const diffPrefix = 'diff --git '
const pairHeader = /^(rename|copy) (from|to) (.+)$/

function parseFile(lines: string[], first: number, end: number): PatchFile {
  let status: PatchStatus = 'modified'
  let move: 'rename' | 'copy' | undefined
  const paths: { from?: string; to?: string } = {}
  let oldMode = false
  let newMode = false
  let cursor = first + 1
  for (; cursor < end; cursor++) {
    const line = lines[cursor]
    if (line.startsWith('--- ') || line.startsWith('Binary files ')) break
    if (line === 'GIT binary patch') fail('unsupported', cursor)
    if (/^index [0-9a-f]+\.\.[0-9a-f]+(?: [0-7]{6})?$/.test(line) ||
        /^(?:dis)?similarity index \d{1,3}%$/.test(line)) continue
    if (/^old mode [0-7]{6}$/.test(line)) { oldMode = true; continue }
    if (/^new mode [0-7]{6}$/.test(line)) { newMode = true; continue }
    if (status === 'modified' && /^new file mode [0-7]{6}$/.test(line)) { status = 'added'; continue }
    if (status === 'modified' && /^deleted file mode [0-7]{6}$/.test(line)) { status = 'deleted'; continue }
    const pair = pairHeader.exec(line)
    if (!pair) fail('format', cursor)
    const kind = pair[1] as typeof move
    const side = pair[2] as keyof typeof paths
    if ((move && move !== kind) || paths[side] !== undefined) fail('format', cursor)
    move = kind
    paths[side] = pair[3]
  }

  if (oldMode !== newMode) fail('format', first)
  const header = lines[first].slice(diffPrefix.length)
  let oldRaw: string
  let newRaw: string
  if (move) {
    if (!paths.from || !paths.to || status !== 'modified') fail('format', first)
    status = move === 'rename' ? 'renamed' : 'copied'
    oldRaw = withPrefix(paths.from, 'a/')
    newRaw = withPrefix(paths.to, 'b/')
  } else {
    // Git repeats the same path for ordinary changes, even for added/deleted
    // files. Split at the midpoint so spaces or " b/" inside a name stay intact.
    const midpoint = Math.floor(header.length / 2)
    oldRaw = header.slice(0, midpoint)
    newRaw = header.slice(midpoint + 1)
  }
  if (header !== `${oldRaw} ${newRaw}`) fail('path', first)
  const oldName = readPatchPath(oldRaw, 'a/', first)
  const newName = readPatchPath(newRaw, 'b/', first)
  if (!move && oldName !== newName) fail('path', first)
  const oldPath = status === 'added' ? null : oldName
  const newPath = status === 'deleted' ? null : newName
  const oldFile = oldPath === null ? '/dev/null' : oldRaw
  const newFile = newPath === null ? '/dev/null' : newRaw

  if (cursor === end) {
    if (status === 'modified' && !oldMode) fail('format', first)
    return { oldPath, newPath, status, binary: false, hunks: 0, additions: 0, deletions: 0 }
  }
  if (lines[cursor].startsWith('Binary files ')) {
    if (cursor + 1 !== end || lines[cursor] !== `Binary files ${oldFile} and ${newFile} differ`) fail('format', cursor)
    return { oldPath, newPath, status, binary: true, hunks: 0, additions: null, deletions: null }
  }
  if (lines[cursor].replace(/\t$/, '') !== `--- ${oldFile}`) fail('path', cursor)
  if (lines[cursor + 1]?.replace(/\t$/, '') !== `+++ ${newFile}`) fail('path', Math.min(cursor + 1, end - 1))
  if (cursor + 2 === end) fail('hunk', cursor + 1)
  return { oldPath, newPath, status, binary: false, ...countHunks(lines, cursor + 2, end) }
}

export function summarizeGitPatch(source: string): { ok: true; report: PatchReport } | { ok: false; issue: PatchIssue } {
  if (source.length > patchTextLimit) return { ok: false, issue: { code: 'length' } }
  if (!source.trim()) return { ok: false, issue: { code: 'empty' } }
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/)
  const first = lines.findIndex(line => line !== '')
  while (lines.at(-1) === '') lines.pop()

  try {
    const starts: number[] = []
    for (let index = first; index < lines.length; index++) {
      const line = lines[index]
      if (line.startsWith('diff --cc ') || line.startsWith('diff --combined ') || line === 'GIT binary patch') {
        fail('unsupported', index)
      }
      if (line.startsWith(diffPrefix)) starts.push(index)
      if (starts.length > patchFileLimit) throw new PatchError({ code: 'files' })
    }
    if (starts[0] !== first) fail('format', first)
    const files = starts.map((start, index) => parseFile(lines, start, starts[index + 1] ?? lines.length))
    const report: PatchReport = { fileCount: files.length, binaryFiles: 0, additions: 0, deletions: 0, files }
    for (const file of files) {
      report.binaryFiles += Number(file.binary)
      report.additions += file.additions ?? 0
      report.deletions += file.deletions ?? 0
    }
    return { ok: true, report }
  } catch (error) {
    if (!(error instanceof PatchError)) throw error
    return { ok: false, issue: error.issue }
  }
}

export const gitPatchExample = `diff --git a/src/greeting.txt b/src/greeting.txt
index 12ce48f..e3de82a 100644
--- a/src/greeting.txt
+++ b/src/greeting.txt
@@ -1,2 +1,3 @@
-Hello!
+Hello, team!
+Thanks for reviewing.
 See you soon.
diff --git a/docs/guide.md b/docs/handbook.md
similarity index 100%
rename from docs/guide.md
rename to docs/handbook.md
diff --git a/assets/logo.png b/assets/logo.png
index b846155..dbae9a1 100644
Binary files a/assets/logo.png and b/assets/logo.png differ
`
