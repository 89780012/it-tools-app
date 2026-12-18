import { describe, expect, it } from 'vitest'
import { gitPatchExample, patchFileLimit, patchTextLimit, summarizeGitPatch } from '../git-patch-stats'

const modification = (path: string) => `diff --git a/${path} b/${path}
--- a/${path}
+++ b/${path}
@@ -1 +1 @@
-old
+new
`
const emptyFile = (path: string) => `diff --git a/${path} b/${path}
new file mode 100644
index 0000000..e69de29
`

describe('summarizeGitPatch', () => {
  it('reports text, metadata-only rename, and binary entries with distinct line counts', () => {
    expect(summarizeGitPatch(gitPatchExample)).toEqual({
      ok: true,
      report: {
        fileCount: 3, binaryFiles: 1, additions: 2, deletions: 1,
        files: [
          { oldPath: 'src/greeting.txt', newPath: 'src/greeting.txt', status: 'modified', binary: false, hunks: 1, additions: 2, deletions: 1 },
          { oldPath: 'docs/guide.md', newPath: 'docs/handbook.md', status: 'renamed', binary: false, hunks: 0, additions: 0, deletions: 0 },
          { oldPath: 'assets/logo.png', newPath: 'assets/logo.png', status: 'modified', binary: true, hunks: 0, additions: null, deletions: null },
        ],
      },
    })
  })

  it('counts multiple hunks and treats content that resembles headers as edited text, including CRLF input', () => {
    const patch = String.raw`diff --git a/folder b/notes.txt b/folder b/notes.txt
--- a/folder b/notes.txt
+++ b/folder b/notes.txt
@@ -1,2 +1,2 @@
--- this is removed
+++ this is added
 still here
@@ -8 +8 @@ an optional context label
-previous
\ No newline at end of file
+replacement
\ Kein Zeilenumbruch am Dateiende`
    expect(summarizeGitPatch('\uFEFF' + patch.replaceAll('\n', '\r\n'))).toMatchObject({
      ok: true,
      report: { additions: 2, deletions: 2, files: [{ newPath: 'folder b/notes.txt', hunks: 2 }] },
    })
  })

  it('decodes Git octal and control escapes in quoted move paths', () => {
    const patch = String.raw`diff --git "a/caf\303\251.txt" "b/caf\303\251\tcopy.txt"
similarity index 80%
copy from "caf\303\251.txt"
copy to "caf\303\251\tcopy.txt"
--- "a/caf\303\251.txt"
+++ "b/caf\303\251\tcopy.txt"
@@ -4,0 +5 @@
+appended content
`
    expect(summarizeGitPatch(patch)).toMatchObject({
      ok: true,
      report: {
        files: [{ oldPath: 'café.txt', newPath: 'café\tcopy.txt', status: 'copied', additions: 1, deletions: 0 }],
      },
    })
  })

  it('recognizes text deletion, binary addition, empty file addition and mode-only change', () => {
    const patch = `diff --git a/old.txt b/old.txt
deleted file mode 100644
--- a/old.txt
+++ /dev/null
@@ -1 +0,0 @@
-deleted
diff --git a/photo.jpg b/photo.jpg
new file mode 100644
Binary files /dev/null and b/photo.jpg differ
${emptyFile('empty.txt')}diff --git a/script b/script
old mode 100644
new mode 100755
`
    expect(summarizeGitPatch(patch)).toMatchObject({
      ok: true,
      report: {
        binaryFiles: 1, additions: 0, deletions: 1,
        files: [
          { oldPath: 'old.txt', newPath: null, status: 'deleted', deletions: 1 },
          { oldPath: null, newPath: 'photo.jpg', status: 'added', binary: true, additions: null },
          { oldPath: null, newPath: 'empty.txt', status: 'added', binary: false, additions: 0 },
          { oldPath: 'script', newPath: 'script', status: 'modified', hunks: 0 },
        ],
      },
    })
  })

  it.each([
    ['', { code: 'empty' }],
    ['example.txt | 2 +-\n 1 file changed', { code: 'format', line: 1 }],
    ['\ndiff --cc conflict.txt', { code: 'unsupported', line: 2 }],
    ['diff --git a/logo.png b/logo.png\nGIT binary patch', { code: 'unsupported', line: 2 }],
    [modification('name').replace('a/name', 'x/name'), { code: 'path', line: 1 }],
    [modification('name').replace('+++ b/name', '+++ b/other'), { code: 'path', line: 3 }],
    [modification('name').replace('+new\n', ''), { code: 'hunk', line: 4 }],
    [modification('name') + '+extra\n', { code: 'hunk', line: 7 }],
    [modification('name').replace('@@ -1 +1 @@', '@@ -0 +1 @@'), { code: 'hunk', line: 4 }],
    [modification('name').replace('@@ -1 +1 @@', '@@ -1,9007199254740992 +1 @@'), { code: 'hunk', line: 4 }],
    [modification('name') + 'diff --git a/next b/next', { code: 'format', line: 7 }],
    [String.raw`diff --git "a/\377" "b/\377"` + '\nold mode 100644\nnew mode 100755', { code: 'path', line: 1 }],
  ])('returns useful errors without a partial report for %#', (input, issue) => {
    expect(summarizeGitPatch(input)).toEqual({ ok: false, issue })
  })

  it('enforces file and UTF-16 length boundaries inclusively', () => {
    const full = Array.from({ length: patchFileLimit }, (_, index) => emptyFile(`file-${index}`)).join('')
    expect(summarizeGitPatch(full)).toMatchObject({ ok: true, report: { fileCount: patchFileLimit } })
    expect(summarizeGitPatch(full + emptyFile('overflow'))).toEqual({ ok: false, issue: { code: 'files' } })

    const base = modification('large')
    const exact = base.replace('new', 'a'.repeat(patchTextLimit - base.length + 3))
    expect(exact).toHaveLength(patchTextLimit)
    expect(summarizeGitPatch(exact)).toMatchObject({ ok: true, report: { additions: 1 } })
    expect(summarizeGitPatch(exact + 'a')).toEqual({ ok: false, issue: { code: 'length' } })
  })
})
