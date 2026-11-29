// @vitest-environment node
import { pbkdf2Sync } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { derivePbkdf2, validatePbkdf2, randomPbkdf2Salt, PBKDF2_HASHES, type Pbkdf2Input } from '../pbkdf2'
const base: Pbkdf2Input = { password: 'password', salt: 'salt', saltFormat: 'text', hash: 'SHA-256', iterations: '1', length: '32' }
afterEach(() => vi.unstubAllGlobals())
describe('PBKDF2 byte-exact derivation', () => {
  it('matches the published PBKDF2-HMAC-SHA256 vector', async () => {
    expect((await derivePbkdf2(base)).hex).toBe('120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b')
  })
  it.each([
    ['password', 'salt', '1', '20', '0c60c80f961f0e71f3a9b524af6012062fe037a6'],
    ['password', 'salt', '2', '20', 'ea6c014dc72d6f8ccd1ed92ace1d41f0d8de8957'],
    ['password', 'salt', '4096', '20', '4b007901b765489abead49d926f721d065a429c1'],
    ['passwordPASSWORDpassword', 'saltSALTsaltSALTsaltSALTsaltSALTsalt', '4096', '25', '3d2eec4fe41c849b80c8d83662c0e44a8b291a964cf2f07038'],
    ['pass\0word', 'sa\0lt', '4096', '16', '56fa6aa75548099dcc37d7f03425e0c3'],
  ])('matches RFC 6070 vector %j / %j', async (password, salt, iterations, length, hex) => {
    expect((await derivePbkdf2({ ...base, hash: 'SHA-1', password, salt, iterations, length })).hex).toBe(hex)
  })
  for (const hash of PBKDF2_HASHES) it.each(['', '你好 🌍', ' مرحبا ', 'é', 'e\u0301', '\uFEFFa\r\nb', 'x'.repeat(10000)])(`matches independent Node implementation for ${hash}: %j`, async password => {
    const actual = await derivePbkdf2({ ...base, password, salt: password, hash, iterations: '2', length: '64' })
    const expected = pbkdf2Sync(password, password, 2, 64, hash.replace('-', '').toLowerCase())
    expect(actual.hex).toBe(expected.toString('hex'))
    expect(actual.base64).toBe(expected.toString('base64'))
    expect(actual.saltHex).toBe(Buffer.from(password).toString('hex'))
    expect(actual.saltBytes).toBe(Buffer.byteLength(password))
    expect(actual).not.toHaveProperty('password')
  })
  it('treats text and hex salt as identical bytes, including NUL and CRLF', async () => {
    const text = await derivePbkdf2({ ...base, salt: '盐\0\r\n' })
    const hex = await derivePbkdf2({ ...base, saltFormat: 'hex', salt: 'E7 9b\t90\r\n00 0D 0a' })
    expect(hex).toEqual(text)
    expect((await derivePbkdf2({ ...base, saltFormat: 'hex', salt: '00ff80' })).saltHex).toBe('00ff80')
  })
  it('accepts one byte and all iteration boundaries', async () => {
    expect((await derivePbkdf2({ ...base, length: '1' })).hex).toBe('12')
    expect(validatePbkdf2({ ...base, iterations: '1000000' }).iterations).toBe(1000000)
    expect(validatePbkdf2({ ...base, iterations: '0000001', length: '01' }).iterations).toBe(1)
    expect(validatePbkdf2({ ...base, saltFormat: 'hex', salt: 'ab'.repeat(5000) }).salt).toHaveLength(5000)
  })
  it.each([
    ['password', 'a'.repeat(10001), 'passwordLimit', 'password'], ['salt', ' '.repeat(10001), 'saltLimit', 'salt'],
    ['password', '\uD800', 'unicode', 'password'], ['salt', '\uDC00', 'unicode', 'salt'],
    ['password', 'a\uD800b', 'unicode', 'password'],
    ...['0','-1','1.5','1e3',' 1','1 ','1000001','00000001','١',''].map(value => ['iterations', value, 'iterations', 'iterations']),
    ...['0','65','1.5','1e1',' 1','001',''].map(value => ['length', value, 'length', 'length']),
    ['hash', 'SHA-224', 'algorithm', 'hash'], ['saltFormat', 'base64', 'format', 'saltFormat'],
  ])('rejects invalid %s input', async (field, value, code, errorField) => {
    await expect(derivePbkdf2({ ...base, [field]: value })).rejects.toMatchObject({ code, field: errorField })
  })
  it.each(['a', '0x12', 'gg', 'ab:c0', 'ab\u00a0cd', 'ab\fcd', 'ab\vcd', '１2'])('rejects malformed hexadecimal %j', async salt => {
    await expect(derivePbkdf2({ ...base, saltFormat: 'hex', salt })).rejects.toMatchObject({ code: 'hex', field: 'salt' })
  })
  it('generates exactly 16 random bytes using the browser CSPRNG', () => {
    const fill = vi.fn((bytes: Uint8Array) => { bytes.set(Array.from({ length: 16 }, (_, index) => index * 16)); return bytes })
    vi.stubGlobal('crypto', { getRandomValues: fill })
    expect(randomPbkdf2Salt()).toBe('00102030405060708090a0b0c0d0e0f0')
    expect(fill).toHaveBeenCalledOnce()
  })
  it('handles missing crypto and native failures', async () => {
    vi.stubGlobal('crypto', {})
    await expect(derivePbkdf2(base)).rejects.toMatchObject({ code: 'unavailable' })
    expect(() => randomPbkdf2Salt()).toThrow('unavailable')
    vi.stubGlobal('crypto', { subtle: { importKey: vi.fn().mockRejectedValue(new Error('unsupported')) } })
    await expect(derivePbkdf2(base)).rejects.toMatchObject({ code: 'failed' })
  })
})
