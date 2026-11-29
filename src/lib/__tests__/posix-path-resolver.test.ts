import { describe, expect, it } from 'vitest'
import { posix } from 'node:path'
import fc from 'fast-check'
import { PosixPathError, resolvePosixPaths } from '../posix-path-resolver'

function rejects(base: string, input: string, code: PosixPathError['code'], field: 'base' | 'paths', line = 0) {
  expect(() => resolvePosixPaths(base, input)).toThrow(PosixPathError)
  try { resolvePosixPaths(base, input) } catch (error) { expect(error).toMatchObject({ code, field, line }) }
}

describe('lexical POSIX path resolution', () => {
  it('normalizes the base and returns absolute and relative paths in order', () => {
    expect(resolvePosixPaths('//app/./src/', '../assets/./logo.svg\nutils//parse.ts\n/etc/nginx/../hosts\n.\n../../../../tmp/')).toEqual({
      base: '/app/src', paths: [
        { original: '../assets/./logo.svg', absolute: '/app/assets/logo.svg', relative: '../assets/logo.svg' },
        { original: 'utils//parse.ts', absolute: '/app/src/utils/parse.ts', relative: 'utils/parse.ts' },
        { original: '/etc/nginx/../hosts', absolute: '/etc/hosts', relative: '../../etc/hosts' },
        { original: '.', absolute: '/app/src', relative: '.' },
        { original: '../../../../tmp/', absolute: '/tmp', relative: '../../tmp' },
      ],
    })
  })
  it.each([
    ['/', '/', '/', '.'], ['/a/b', '/', '/', '../..'], ['/', '../../x', '/x', 'x'],
    ['/../../', '//a///', '/a', 'a'], ['/a/b', '/a/bc', '/a/bc', '../bc'],
    ['/a/b', '../B', '/a/B', '../B'], ['/a/../b', '..', '/', '..'],
  ])('resolves base %s and path %s', (base, input, absolute, relative) => {
    expect(resolvePosixPaths(base, input).paths[0]).toEqual({ original: input, absolute, relative })
  })
  it('retains duplicates, spaces, case, combining characters and emoji', () => {
    const input = ' x \n x \nA\na\ne\u0301\né\n😀\n '
    const result = resolvePosixPaths('/ a /', input)
    expect(result.base).toBe('/ a ')
    expect(result.paths.map(p => p.relative)).toEqual(input.split('\n'))
    expect(result.paths[0].absolute).toBe('/ a / x ')
  })
  it('does not expand shell, Windows, URL, percent or quoting syntax', () => {
    for (const path of ['~/$HOME', 'C:\\temp\\a', 'a%2F..%2Fb', 'https://example.com/x', '"a b"', '__proto__']) {
      const result = resolvePosixPaths('/app', path).paths[0]
      expect(result.absolute).toBe(posix.resolve('/app', path))
      expect(result.original).toBe(path)
    }
  })
  it('accepts CRLF and skips only truly empty lines', () => {
    expect(resolvePosixPaths('/', '\r\na\r\n\r\n \r\n').paths.map(p => p.original)).toEqual(['a', ' '])
  })
  it('accepts inclusive base and per-path length boundaries', () => {
    const base = '/' + 'x'.repeat(4095), input = 'y'.repeat(4096)
    expect(resolvePosixPaths(base, input).paths[0].absolute.length).toBe(8193)
    rejects(base + 'x', '.', 'limit', 'base')
    rejects('/', input + 'y', 'pathLength', 'paths', 1)
  })
  it('counts UTF-16 units rather than code points', () => {
    expect(resolvePosixPaths('/', '😀'.repeat(2048)).paths).toHaveLength(1)
    rejects('/', '😀'.repeat(2049), 'pathLength', 'paths', 1)
  })
  it('enforces total input and physical line boundaries including blank lines', () => {
    const maximum = Array(5).fill('x'.repeat(3999)).join('\n') + '\n'
    expect(maximum.length).toBe(20000)
    expect(resolvePosixPaths('/', maximum).paths).toHaveLength(5)
    rejects('/', maximum + 'x', 'limit', 'paths')
    expect(resolvePosixPaths('/', 'a' + '\n'.repeat(99)).paths).toHaveLength(1)
    expect(resolvePosixPaths('/', Array(100).fill('a').join('\n')).paths).toHaveLength(100)
    rejects('/', 'a' + '\n'.repeat(100), 'lines', 'paths')
  })
  it.each(['', '\n', '\r\n\r\n'])('rejects no paths %j', input => rejects('/', input, 'empty', 'paths'))
  it.each(['', '.', 'a/b', ' /app', 'C:\\temp'])('requires an absolute base %j', base => rejects(base, '.', 'baseAbsolute', 'base'))
  it('rejects every C0 control and DEL in individual paths or the base', () => {
    for (const cp of [...Array.from({ length: 32 }, (_, i) => i), 127]) {
      const char = String.fromCharCode(cp)
      rejects('/a' + char, '.', 'characters', 'base')
      if (cp !== 10) rejects('/', 'a\nb' + char, 'characters', 'paths', 2)
    }
  })
  it.each(['\ud800', '\udfff', 'x\ud800y'])('rejects unpaired UTF-16 %j', char => {
    rejects('/' + char, '.', 'characters', 'base')
    rejects('/', '\na' + char, 'characters', 'paths', 2)
  })
  it('matches Node POSIX resolution and relative paths for 500 generated cases', () => {
    const part = fc.constantFrom('a', 'B', '..', '.', '', ' x ', '😀', 'é', 'e\u0301', 'a\\b', '$HOME', '%2f')
    const path = fc.array(part, { minLength: 1, maxLength: 30 }).map(parts => parts.join('/'))
    fc.assert(fc.property(path, path, fc.boolean(), (baseTail, pathTail, absolute) => {
      const base = '/' + baseTail, input = (absolute ? '/' : './') + pathTail
      const result = resolvePosixPaths(base, input)
      expect(result.base).toBe(posix.resolve(base))
      expect(result.paths[0].absolute).toBe(posix.resolve(base, input))
      expect(result.paths[0].relative).toBe(posix.relative(base, posix.resolve(base, input)) || '.')
      expect(resolvePosixPaths(base, result.paths[0].relative).paths[0].absolute).toBe(result.paths[0].absolute)
    }), { numRuns: 500 })
  })
})
