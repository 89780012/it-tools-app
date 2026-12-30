import { describe, expect, it } from 'vitest'
import { convertLineEndings, lineEndingBytes, mixedLineEndingExample } from '../line-ending-converter'

const encode = (text: string) => new TextEncoder().encode(text)

describe('convertLineEndings', () => {
  it('counts CRLF as one break and changes only ASCII line ending sequences', () => {
    expect(convertLineEndings(mixedLineEndingExample, 'CRLF', 'keep')).toEqual({
      ok: true, text: 'server=example.test\r\nport=443\r\nmode=local\r\nworkers=2',
      counts: { LF: 1, CRLF: 1, CR: 1 }, outputEndings: 3, outputBytes: 52, bom: false, finalEnding: false,
    })
    const content = '𐍈\t中 \u0085\u2028\u2029'
    expect(convertLineEndings(encode(`\uFEFF${content}\r\r\n\n`), 'CR', 'keep')).toEqual({
      ok: true, text: `\uFEFF${content}\r\r\r`,
      counts: { LF: 1, CRLF: 1, CR: 1 }, outputEndings: 3, outputBytes: 23, bom: true, finalEnding: true,
    })
  })

  it('adds a missing final break, preserves existing breaks and strips every trailing break on request', () => {
    expect(convertLineEndings('config', 'CRLF', 'add')).toMatchObject({ text: 'config\r\n', outputEndings: 1, finalEnding: true })
    expect(convertLineEndings('config\n\r\n', 'CRLF', 'add')).toMatchObject({ text: 'config\r\n\r\n', outputEndings: 2 })
    expect(convertLineEndings('config\n \r\n\r', 'CRLF', 'remove')).toMatchObject({ text: 'config\r\n ', outputEndings: 1, finalEnding: false })
    expect(convertLineEndings('\n\n\r', 'LF', 'remove')).toMatchObject({ text: '', outputEndings: 0, outputBytes: 0, finalEnding: false })
    expect(convertLineEndings(encode('\uFEFF\n'), 'LF', 'remove')).toMatchObject({ text: '\uFEFF', outputEndings: 0, outputBytes: 3, bom: true })
  })

  it('rejects empty, malformed, NUL and oversized inputs', () => {
    for (const input of ['', new Uint8Array()]) {
      expect(convertLineEndings(input, 'LF', 'keep')).toEqual({ ok: false, error: 'empty' })
    }
    for (const input of [Uint8Array.of(0xc0, 0xaf), Uint8Array.of(0, 0x41), '\uD800']) {
      expect(convertLineEndings(input, 'LF', 'keep')).toEqual({ ok: false, error: 'invalidText' })
    }
    for (const input of [new Uint8Array(lineEndingBytes + 1), 'ñ'.repeat(lineEndingBytes / 2 + 1)]) {
      expect(convertLineEndings(input, 'LF', 'keep')).toEqual({ ok: false, error: 'tooLarge' })
    }
  })

  it('accepts exactly 1 MiB and accounts for expansion of every LF to CRLF', () => {
    const text = '\n'.repeat(lineEndingBytes)
    expect(convertLineEndings(text, 'CRLF', 'keep')).toMatchObject({
      ok: true, outputEndings: lineEndingBytes, outputBytes: lineEndingBytes * 2,
    })
    expect(convertLineEndings(encode('ñ'.repeat(lineEndingBytes / 2)), 'LF', 'add')).toMatchObject({
      ok: true, outputEndings: 1, outputBytes: lineEndingBytes + 1,
    })
  })
})
