import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { compareTexts, noFinalNewlineMarker } from '../developer-diff'
import { applyUnifiedDiff, unifiedDiffExample, unifiedDiffTextLimit } from '../unified-diff-applier'

const headers = '--- a/example.txt\n+++ b/example.txt\n'
const apply = (source: string, hunks: string) => applyUnifiedDiff(source, headers + hunks)

describe('applyUnifiedDiff', () => {
  it('applies the example and reports the exact number of changed lines', () => {
    expect(applyUnifiedDiff(unifiedDiffExample.source, unifiedDiffExample.patch)).toEqual({
      ok: true, text: 'port=8080\nworkers=4\nmode=production\nlog_level=info\n',
      hunks: 1, added: 2, removed: 1,
    })
  })

  it('keeps untouched gaps and applies later hunks at coordinates adjusted for earlier changes', () => {
    const patch = 'diff --git a/example.txt b/example.txt\nindex 30ab1de..b2f0c16 100644\n' + headers
      + '@@ -1 +1,2 @@ first\n-a\n+A\n+extra\n@@ -4 +4,0 @@\n-d\n@@ -6,0 +7 @@\n+tail'
    expect(applyUnifiedDiff('a\nb\nc\nd\ne\nf\n', patch)).toEqual({
      ok: true, text: 'A\nextra\nb\nc\ne\nf\ntail\n', hunks: 3, added: 3, removed: 2,
    })
  })

  it('accepts zero-length ranges at file boundaries and an empty result', () => {
    expect(apply('', '@@ -0,0 +1 @@\n+added\n')).toMatchObject({ ok: true, text: 'added\n' })
    expect(apply('old\n', '@@ -1 +0,0 @@\n-old\n')).toMatchObject({ ok: true, text: '' })
    expect(apply('old\n', '@@ -0,0 +1 @@\n+first\n')).toMatchObject({ ok: true, text: 'first\nold\n' })
  })

  it('supports timestamped file headers, blank context and CRLF input', () => {
    const patch = '--- old file\t2026-12-28 09:00:00 +0800\n+++ new file\t2026-12-28 09:10:00 +0800\n'
      + '@@ -1,3 +1,3 @@\n \n-old\n+new\n \tindented\n'
    expect(applyUnifiedDiff('\r\nold\r\n\tindented\r\n', patch.replaceAll('\n', '\r\n')))
      .toMatchObject({ ok: true, text: '\nnew\n\tindented\n' })
  })

  it('requires an exact context and removal match at the declared position', () => {
    expect(apply('prefix\nold\n', '@@ -1 +1 @@\n-old\n+new\n')).toEqual({
      ok: false, issue: { code: 'mismatch', line: 4, sourceLine: 1 },
    })
    expect(apply('old\ncontext \n', '@@ -1,2 +1,2 @@\n-old\n+new\n context\n')).toEqual({
      ok: false, issue: { code: 'mismatch', line: 6, sourceLine: 2 },
    })
  })

  it('preserves or changes the final newline according to the patch', () => {
    const marker = noFinalNewlineMarker
    expect(apply('old', `@@ -1 +1 @@\n-old\n${marker}\n+new\n${marker}\n`))
      .toMatchObject({ ok: true, text: 'new' })
    expect(apply('old', `@@ -1 +1 @@\n-old\n${marker}\n+new\n`))
      .toMatchObject({ ok: true, text: 'new\n' })
    expect(apply('old\n', `@@ -1 +1 @@\n-old\n+new\n${marker}\n`))
      .toMatchObject({ ok: true, text: 'new' })
    expect(apply('old', '@@ -1 +1 @@\n-old\n+new\n'))
      .toMatchObject({ ok: false, issue: { code: 'mismatch', line: 4, sourceLine: 1 } })
    expect(apply('old\nrest\n', `@@ -1 +1 @@\n-old\n+new\n${marker}\n`))
      .toMatchObject({ ok: false, issue: { code: 'newline', line: 6 } })
    expect(apply('old', '@@ -1,0 +2 @@\n+tail\n'))
      .toMatchObject({ ok: false, issue: { code: 'newline', line: 3 } })
  })

  it.each([
    ['@@ -1 +2 @@\n-a\n+A\n', 'range', 3],
    ['@@ -0 +1 @@\n-a\n+A\n', 'range', 3],
    ['@@ -9007199254740992 +1 @@\n-a\n+A\n', 'range', 3],
    ['@@ -1,3 +1 @@\n-a\n+A\n', 'range', 3],
    ['@@ -1 +1 @@\n-a\n+A\n@@ -1 +1 @@\n-a\n+B\n', 'range', 6],
    ['@@ -1 +1 @@\n-a\n', 'format', 5],
    ['@@ -1 +1 @@\n-a\n-b\n+A\n', 'format', 5],
    ['@@ -1 +1 @@\n a\n', 'format', 3],
    ['@@ -1 +1 @@\n-a\n+A\n' + headers + '@@ -2 +2 @@\n-b\n+B\n', 'format', 6],
  ])('rejects invalid ranges, counts and additional sections (%#)', (hunks, code, line) => {
    expect(apply('a\nb\n', hunks)).toEqual({ ok: false, issue: { code, line } })
  })

  it('rejects blank input, binary and file-creation patches and enforces input size', () => {
    expect(applyUnifiedDiff('', ' \r\n')).toMatchObject({ ok: false, issue: { code: 'empty' } })
    expect(applyUnifiedDiff('', 'diff --git a/x b/x\nBinary files a/x and b/x differ\n'))
      .toMatchObject({ ok: false, issue: { code: 'headers', line: 2 } })
    expect(applyUnifiedDiff('', '--- /dev/null\n+++ b/x\n@@ -0,0 +1 @@\n+x\n'))
      .toMatchObject({ ok: false, issue: { code: 'headers', line: 1 } })
    const source = 'x'.repeat(unifiedDiffTextLimit - 1) + '\n'
    expect(apply(source, '@@ -0,0 +1 @@\n+first\n')).toMatchObject({ ok: true })
    expect(apply(source + 'x', '@@ -0,0 +1 @@\n+first\n'))
      .toMatchObject({ ok: false, issue: { code: 'sourceLimit' } })
    expect(applyUnifiedDiff('', 'x'.repeat(unifiedDiffTextLimit + 1)))
      .toMatchObject({ ok: false, issue: { code: 'patchLimit' } })
  })

  it('round-trips generated patches with repeated lines, Unicode and missing final newlines', () => {
    const document = fc.tuple(
      fc.array(fc.constantFrom('', 'a', 'b', '字', 'a ', '\tb', '---', '+++'), { maxLength: 20 }),
      fc.boolean(),
    ).map(([lines, newline]) => lines.join('\n') + (newline ? '\n' : ''))
    fc.assert(fc.property(document, document, (before, after) => {
      const { unified, equal } = compareTexts(before, after)
      if (!equal) expect(applyUnifiedDiff(before, unified)).toMatchObject({ ok: true, text: after })
    }), { numRuns: 300, seed: 237 })
  })
})
