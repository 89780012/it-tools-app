import { describe, expect, it } from 'vitest'
import { parseImageReference as parse, ImageReferenceError } from '../docker-image-reference'

const sha256 = `sha256:${'a'.repeat(64)}`, sha512 = `sha512:${'0123456789abcdef'.repeat(8)}`
function reject(input: string, code: ImageReferenceError['code']) {
  expect(() => parse(input)).toThrow(ImageReferenceError)
  try { parse(input) } catch (error) { expect(error).toMatchObject({ code }) }
}

describe('Docker image references', () => {
  it('expands Docker Hub defaults with an explicit mutable latest tag', () => {
    expect(parse('ubuntu')).toEqual({ registry: 'docker.io', repository: 'library/ubuntu', tag: 'latest', digest: null,
      normalized: 'docker.io/library/ubuntu:latest', pullTarget: 'docker.io/library/ubuntu:latest' })
    for (const input of ['library/ubuntu', 'docker.io/ubuntu', 'index.docker.io/ubuntu', 'DOCKER.IO/ubuntu', ' \t\r\nubuntu\t ']) {
      expect(parse(input)).toEqual(parse('ubuntu'))
    }
  })
  it('preserves repository paths and case-sensitive tags', () => {
    expect(parse('acme/my__app---test.v2_3:V1_rc.2-beta')).toEqual({ registry: 'docker.io', repository: 'acme/my__app---test.v2_3', tag: 'V1_rc.2-beta', digest: null,
      normalized: 'docker.io/acme/my__app---test.v2_3:V1_rc.2-beta', pullTarget: 'docker.io/acme/my__app---test.v2_3:V1_rc.2-beta' })
    expect(parse('ubuntu:_').tag).toBe('_')
  })
  it('distinguishes registry ports from tags and normalizes hosts', () => {
    expect(parse('REGISTRY.Example:05000/team/api:Release').normalized).toBe('registry.example:5000/team/api:Release')
    expect(parse('localhost/api').normalized).toBe('localhost/api:latest')
    expect(parse('localhost:65535/api').registry).toBe('localhost:65535')
    expect(parse('localhost:000001/api').registry).toBe('localhost:1')
    expect(parse('192.0.2.1:1/api').registry).toBe('192.0.2.1:1')
    expect(parse('Registry/api').registry).toBe('Registry')
    expect(parse('Registry:5000/api').registry).toBe('registry:5000')
    expect(parse('LOCALHOST/api').registry).toBe('localhost')
    expect(parse('registry/api').repository).toBe('registry/api')
    expect(parse('docker.io:443/api').repository).toBe('api')
    expect(parse('index.docker.io:443/api').registry).toBe('index.docker.io:443')
  })
  it('validates and compresses bracketed IPv6 without confusing address colons with tags', () => {
    expect(parse('[2001:0DB8:0:0:0:0:0:1]:5000/app:V2').normalized).toBe('[2001:db8::1]:5000/app:V2')
    expect(parse('[::1]/app').normalized).toBe('[::1]/app:latest')
    expect(parse('[::ffff:192.0.2.1]/app').registry).toBe('[::ffff:c000:201]')
  })
  it.each([sha256, sha512])('supports a digest alone or with a tag: %s', digest => {
    const result = parse(`ghcr.io/acme/api:1.2@${digest}`)
    expect(result).toEqual({ registry: 'ghcr.io', repository: 'acme/api', tag: '1.2', digest,
      normalized: `ghcr.io/acme/api:1.2@${digest}`, pullTarget: `ghcr.io/acme/api@${digest}` })
    expect(parse(`ubuntu@${digest}`)).toMatchObject({ tag: null, digest, normalized: `docker.io/library/ubuntu@${digest}` })
    expect(parse(result.normalized)).toEqual(result)
    expect(parse(result.pullTarget).digest).toBe(digest)
  })
  it('accepts exact tag, name and total-input limits', () => {
    expect(parse(`a:${'X'.repeat(128)}`).tag).toHaveLength(128)
    expect(parse('a'.repeat(237)).normalized.split(':')[0]).toHaveLength(255)
    expect(parse(' '.repeat(1018) + 'ubuntu')).toEqual(parse('ubuntu'))
    const hostname = 'a'.repeat(63) + '.com'
    expect(parse(`${hostname}/a`).registry).toBe(hostname)
    reject(`a:${'x'.repeat(129)}`, 'tag')
    reject('a'.repeat(238), 'nameLength')
    reject(' '.repeat(1019) + 'ubuntu', 'length')
    reject('a'.repeat(64) + '.com/a', 'registry')
  })
  it.each(['', ' \t\r\n'])('rejects empty input %j', input => reject(input, 'empty'))
  it.each(['https://ghcr.io/a', 'docker pull ubuntu', 'ubuntu\nfoo', 'ubuntu\u00a0', '镜像', 'ubuntu\\foo', 'ubuntu\0', 'a\u007f'])('rejects unsupported syntax %j', input => reject(input, 'syntax'))
  it.each(['Ubuntu', 'acme/App', '/ubuntu', 'a/', 'a//b', 'a...b', 'a___b', 'a..b', 'a.-b', 'a_', '-a', 'a/./b', 'a/../b', 'a?x=1', 'a#x'])('rejects invalid repository %j', input => reject(input, 'repository'))
  it.each(['registry.example:/app', 'registry.example:0/app', 'registry.example:65536/app', 'registry.example:abc/app', 'bad_.example/app', '-bad.example/app', 'bad-.example/app', 'bad..example/app', '256.1.1.1/app', '01.2.3.4/app', '127.1/app', '[:::]/app', '[2001:db8::1/app', '[::1]x/app', '[fe80::1%eth0]/app', '2001:db8::1/app'])('rejects invalid registry %j', input => reject(input, 'registry'))
  it.each(['a:', 'a:.x', 'a:-x', 'a:one:two', 'a:v+1'])('rejects invalid tags %j', input => reject(input, 'tag'))
  it.each(['a@', 'a@sha256:abcd', `a@sha256:${'A'.repeat(64)}`, `a@SHA256:${'a'.repeat(64)}`, `a@sha256:${'0'.repeat(63)}`, `a@sha512:${'f'.repeat(129)}`, `a@md5:${'f'.repeat(32)}`, `a@${sha256}@${sha256}`])('rejects invalid digests %j', input => reject(input, 'digest'))
  it('normalizes representative references idempotently and retains exported fields', () => {
    for (const input of ['alpine:3.21', 'acme/api', 'Registry/api', 'REGISTRY:5000/api', 'LOCALHOST/api', 'localhost:5000/team/api:v1', '[::1]:5000/app', `a:Test@${sha256}`, `a@${sha512}`]) {
      const parsed = parse(input)
      expect(parse(parsed.normalized)).toEqual(parsed)
      expect(JSON.parse(JSON.stringify(parsed))).toEqual(parsed)
      expect(parsed.normalized).not.toMatch(/undefined|null/)
    }
  })
})
