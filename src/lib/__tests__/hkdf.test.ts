// @vitest-environment node
import { hkdfSync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { deriveHkdf, validateHkdf, HKDF_HASHES, type HkdfInput } from '../hkdf'
const vector: HkdfInput = { ikm: '0b'.repeat(22), salt: '000102030405060708090a0b0c', info: 'f0f1f2f3f4f5f6f7f8f9', format: 'hex', hash: 'SHA-256', length: '42' }
afterEach(() => vi.unstubAllGlobals())
describe('RFC 5869 extract-and-expand', () => {
  it('matches RFC 5869 SHA-256 test case 1', async () => {
    expect((await deriveHkdf(vector)).hex).toBe('3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865')
  })
  it('matches RFC 5869 test case 2 across multiple expansion blocks', async () => {
    const range = (start: number) => Array.from({ length: 80 }, (_, i) => (start + i).toString(16).padStart(2, '0')).join('')
    const result = await deriveHkdf({ ...vector, ikm: range(0), salt: range(0x60), info: range(0xb0), length: '82' })
    expect(result.hex).toBe('b11e398dc80327a1c8e7f78c596a49344f012eda2d4efad8a050cc4c19afa97c59045a99cac7827271cb41c65e590e09da3275600c2f09b8367793a9aca3db71cc30c58179ec3e87c14c01d5c1f3434f1d87')
  })
  it('matches RFC 5869 test case 3 with empty salt and info', async () => {
    expect((await deriveHkdf({ ...vector, salt: '', info: '' })).hex).toBe('8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8')
  })
  for (const hash of HKDF_HASHES) it.each(['', '你好 🌍', ' مرحبا ', 'é', 'e\u0301', '\0\r\n', 'x'.repeat(10000)])(`matches independent Node HKDF for ${hash}: %.20s`, async ikm => {
    const input = { ...vector, ikm, salt: ikm, info: '应用\0context', format: 'text', hash, length: '1024' }
    const result = await deriveHkdf(input)
    const expected = Buffer.from(hkdfSync(hash.replace('-', '').toLowerCase(), ikm, input.salt, input.info, 1024))
    expect(result.hex).toBe(expected.toString('hex'))
    expect(result.base64).toBe(expected.toString('base64'))
    expect(result.ikmBytes).toBe(Buffer.byteLength(ikm))
    expect(result).not.toHaveProperty('ikm'); expect(result).not.toHaveProperty('salt'); expect(result).not.toHaveProperty('info')
  })
  it('preserves UTF-8, NUL, whitespace and byte order; accepts hex ASCII whitespace', async () => {
    const ikm = ' 盐\0\r\n'
    const text = await deriveHkdf({ ...vector, ikm, salt: ikm, info: ikm, format: 'text', length: '1' })
    const hex = Buffer.from(ikm).toString('hex').toUpperCase().match(/../g)!.join(' \t\r\n')
    expect(await deriveHkdf({ ...vector, ikm: hex, salt: hex, info: hex, length: '1' })).toEqual(text)
    expect(text.hex).toHaveLength(2)
    expect((await deriveHkdf({ ...vector, salt: '', info: '' })).hex).toBe((await deriveHkdf({ ...vector, salt: '00'.repeat(32), info: '' })).hex)
  })
  it('accepts exact data and byte limits', async () => {
    expect(validateHkdf({ ...vector, ikm: 'ab'.repeat(5000), salt: 'ab'.repeat(5000), info: 'ab'.repeat(1024) }).info).toHaveLength(1024)
    expect(validateHkdf({ ...vector, format: 'text', info: 'é'.repeat(512) }).info).toHaveLength(1024)
    expect((await deriveHkdf({ ...vector, info: 'ab'.repeat(1024), length: '1024' })).hex).toHaveLength(2048)
    expect(validateHkdf({ ...vector, length: '0001' }).length).toBe(1)
  })
  it('context changes the derived key', async () => {
    expect((await deriveHkdf({ ...vector, info: '00' })).hex).not.toBe((await deriveHkdf({ ...vector, info: '01' })).hex)
  })
  it.each([
    ...['ikm','salt','info'].map(field => [field, 'a'.repeat(10001), 'limit']),
    ['info', 'aa'.repeat(1025), 'infoLimit'], ['ikm', 'a', 'hex'], ['salt', '0x12', 'hex'], ['info', 'ab\u00a0cd', 'hex'],
    ['ikm', 'gg', 'hex'], ['salt', 'ab:cd', 'hex'], ['info', 'ab\vcd', 'hex'],
    ...['0','1025','-1','1.5','1e2',' 1','1 ','00001','١',''].map(value => ['length', value, 'length']),
    ['hash', 'SHA-1', 'hash'], ['format', 'base64', 'format'],
  ])('rejects invalid %s', async (field, value, code) => {
    await expect(deriveHkdf({ ...vector, [field]: value })).rejects.toMatchObject({ code, field })
  })
  it.each(['ikm','salt','info'] as const)('rejects unpaired surrogates in %s', async field => {
    await expect(deriveHkdf({ ...vector, format: 'text', [field]: '\ud800' })).rejects.toMatchObject({ code: 'unicode', field })
    await expect(deriveHkdf({ ...vector, format: 'text', [field]: '\udc00' })).rejects.toMatchObject({ code: 'unicode', field })
  })
  it('limits context by UTF-8 bytes rather than character count', () => {
    expect(() => validateHkdf({ ...vector, format: 'text', info: 'é'.repeat(513) })).toThrow('infoLimit')
  })
  it('handles unavailable crypto and native errors', async () => {
    vi.stubGlobal('crypto', {})
    await expect(deriveHkdf(vector)).rejects.toMatchObject({ code: 'unavailable' })
    vi.stubGlobal('crypto', { subtle: { importKey: vi.fn().mockRejectedValue(new Error('unsupported')) } })
    await expect(deriveHkdf(vector)).rejects.toMatchObject({ code: 'failed' })
  })
})
