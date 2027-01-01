// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { lookupSourceMap, readSourceMapFile, sourceMapExample } from '../source-map-lookup'

function map(mappings: string, fields = {}) {
  return JSON.stringify({ version: 3, sources: ['first.ts', 'second.ts'], names: ['first', 'second'], mappings, ...fields })
}

describe('Source Map Position Lookup', () => {
  it('uses one-based generated and original positions and exports map paths verbatim', () => {
    expect(lookupSourceMap(sourceMapExample, '1', ' 004 ')).toEqual({
      report: {
        generated: { file: 'app.min.js', line: 1, column: 4, segmentColumn: 1 },
        original: { source: 'src/app.ts', sourceRoot: '../', line: 2, column: 3, name: 'greet' },
      },
      excerpt: '  greet("IT Tools")',
    })
    expect(lookupSourceMap(sourceMapExample, '1', '7').report.original).toMatchObject({ line: 2, column: 8, name: null })
  })

  it('carries source, original row, original column and name deltas across lines', () => {
    const text = map('AACCA,KCIEC;ADJHD')
    expect(lookupSourceMap(text, '1', '6').report.original).toMatchObject({ source: 'second.ts', line: 6, column: 4, name: 'second' })
    expect(lookupSourceMap(text, '2', '1').report.original).toMatchObject({ source: 'first.ts', line: 2, column: 1, name: 'first' })
  })

  it('chooses the greatest segment start on the requested line, including unmapped starts', () => {
    const text = map('iBAAA,K;;GACA')
    expect(lookupSourceMap(text, '1', '17').report.generated.segmentColumn).toBeNull()
    expect(lookupSourceMap(text, '1', '18').report.original).toMatchObject({ line: 1, column: 1 })
    expect(lookupSourceMap(text, '1', '25').report).toMatchObject({ generated: { segmentColumn: 23 }, original: null })
    expect(lookupSourceMap(text, '2', '100').report).toMatchObject({ generated: { segmentColumn: null }, original: null })
    expect(lookupSourceMap(text, '3', '4').report.original).toMatchObject({ line: 2, column: 1 })
  })

  it('handles out-of-order segments and prefers the first original position at a shared start', () => {
    const text = map('K,DACA')
    expect(lookupSourceMap(text, '1', '5').report.original).toMatchObject({ source: 'first.ts', line: 2, column: 1 })
    expect(lookupSourceMap(text, '1', '6').report).toMatchObject({ generated: { segmentColumn: 6 }, original: null })

    const tied = map('K,AAAA,ACACA')
    expect(lookupSourceMap(tied, '1', '6').report.original).toMatchObject({ source: 'first.ts', line: 1, column: 1 })
  })

  it('accepts empty lines, missing names and unlabelled sources', () => {
    const text = map(';AACAA;', { sources: [null], names: ['entry'], file: null })
    expect(lookupSourceMap(`\ufeff${text}`, '2', '1')).toEqual({
      report: {
        generated: { file: null, line: 2, column: 1, segmentColumn: 1 },
        original: { source: null, sourceRoot: null, line: 2, column: 1, name: 'entry' },
      },
      excerpt: null,
    })
    expect(lookupSourceMap(map('AAAA', { names: undefined }), '1', '1').report.original?.name).toBeNull()
    expect(lookupSourceMap(map('', { sources: [] }), '1', '1').report.original).toBeNull()
  })

  it('bounds excerpts around the mapped column and handles source line endings', () => {
    const blanks = ' '.repeat(600)
    const content = `α\r\nexport const café = 1\r${blanks}const target = true${blanks}\u2028end`
    const text = map('AACA;AAEA', { sourcesContent: [content] })
    expect(lookupSourceMap(text, '1', '1').excerpt).toBe('export const café = 1')
    const long = lookupSourceMap(map('AAEwpB', { sourcesContent: [content] }), '1', '1').excerpt
    expect(long).toContain('const target = true')
    expect(long).toHaveLength(502)
    expect(long?.startsWith('…')).toBe(true)
    expect(long?.endsWith('…')).toBe(true)
    expect(lookupSourceMap(text, '2', '1').excerpt).toBe('end')
    expect(lookupSourceMap(map('AAEA', { sourcesContent: ['short'] }), '1', '1').excerpt).toBeNull()
  })

  it.each([
    ['   ', 'empty'],
    ['{', 'json'],
    ['null', 'structure'],
    [map('AAAA', { version: '3' }), 'version'],
    [map('AAAA', { sections: [] }), 'indexed'],
    [map('AAAA', { sources: [1] }), 'structure'],
    [map('AAAA', { names: [null] }), 'structure'],
    [map('AAAA', { sourcesContent: 'content' }), 'structure'],
    [map('AAAA', { mappings: ['AAAA'] }), 'structure'],
    [map('AAAA', { file: 7 }), 'structure'],
  ])('rejects invalid map input (%s)', (text, code) => {
    expect(() => lookupSourceMap(text, '1', '1')).toThrow(expect.objectContaining({ code, field: 'map' }))
  })

  it.each(['A,', ',AAAA', 'A,,A', 'AA', 'AAA', 'AAAAAA', 'Aa?', 'g', 'ggggggE', 'gggggggA', 'B', 'ADAA', 'AEAA', 'AADA', 'AAAD', 'AAAAE'])(
    'rejects malformed or out-of-range segments (%s) even after the matched line', segment => {
      expect(() => lookupSourceMap(map(`AAAA;${segment}`), '1', '1')).toThrow(expect.objectContaining({
        code: 'mapping', mappingLine: 2,
      }))
    },
  )

  it('handles the 32-bit VLQ limits without wrapping accumulators', () => {
    const text = map('+/////DAAA,CAAC,BAAE')
    expect(lookupSourceMap(text, '1', '1').report).toMatchObject({ generated: { segmentColumn: 1 }, original: { column: 4 } })
    expect(lookupSourceMap(text, '1', '2147483648').report.original?.column).toBe(1)
    expect(lookupSourceMap(text, '1', '2147483649').report.original?.column).toBe(2)
  })

  it.each(['', '0', '-1', '+1', '1e2', '1.0', '9007199254740992'])('rejects an invalid line or column (%s)', value => {
    expect(() => lookupSourceMap(sourceMapExample, value, '1')).toThrow(expect.objectContaining({ code: 'position', field: 'line' }))
    expect(() => lookupSourceMap(sourceMapExample, '1', value)).toThrow(expect.objectContaining({ code: 'position', field: 'column' }))
  })

  it('accepts the inclusive text limit and rejects larger pastes', () => {
    const text = sourceMapExample.padEnd(2_097_152, ' ')
    expect(lookupSourceMap(text, '1', '9007199254740991').report.original?.line).toBe(2)
    expect(() => lookupSourceMap(`${text} `, '1', '1')).toThrow(expect.objectContaining({ code: 'size' }))
  })

  it('loads UTF-8 maps with a BOM and separately bounds the file by bytes', async () => {
    const limit = 2 * 1024 * 1024
    const bytes = new Uint8Array(limit).fill(32)
    bytes.set(new TextEncoder().encode(`\ufeff${sourceMapExample}`))
    const contents = await readSourceMapFile(new File([bytes], 'valid.map'))
    expect(contents.trimEnd()).toBe(sourceMapExample)
    await expect(readSourceMapFile(new File([bytes, 'x'], 'oversize.map'))).rejects.toMatchObject({ code: 'fileSize', field: 'file' })
    await expect(readSourceMapFile(new File([new Uint8Array([255])], 'non-utf8.map'))).rejects.toMatchObject({ code: 'fileRead', field: 'file' })
  })
})
