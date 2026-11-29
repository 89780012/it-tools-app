export type ImageReferenceErrorCode = 'empty' | 'length' | 'syntax' | 'registry' | 'repository' | 'nameLength' | 'tag' | 'digest'
export class ImageReferenceError extends Error {
  constructor(public code: ImageReferenceErrorCode) { super(code) }
}
export interface ImageReference {
  registry: string
  repository: string
  tag: string | null
  digest: string | null
  normalized: string
  pullTarget: string
}

function registryName(input: string): string {
  let host: string, port: string | undefined
  if (input.startsWith('[')) {
    const match = /^(\[[0-9a-fA-F:.]+\])(?::([0-9]+))?$/.exec(input)
    if (!match) throw new ImageReferenceError('registry')
    try { host = new URL(`http://${match[1]}`).hostname }
    catch { throw new ImageReferenceError('registry') }
    port = match[2]
  } else {
    const match = /^([^:]+)(?::([0-9]+))?$/.exec(input)
    if (!match) throw new ImageReferenceError('registry')
    host = match[1].toLowerCase(); port = match[2]
    if (host.length > 253 || !host.split('.').every(label =>
      label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) throw new ImageReferenceError('registry')
    if (/^[0-9.]+$/.test(host) && (!/^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      !host.split('.').every(part => /^(0|[1-9][0-9]*)$/.test(part) && Number(part) <= 255))) throw new ImageReferenceError('registry')
    // Lowercasing a bare mixed-case registry would turn it into a Hub namespace.
    if (!port && !host.includes('.') && host !== 'localhost') host = match[1]
  }
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) throw new ImageReferenceError('registry')
  if (!port && host === 'index.docker.io') host = 'docker.io'
  return host + (port ? `:${Number(port)}` : '')
}

/** Bounded, local Docker-style named references; digest support is SHA-256/512 only. */
export function parseImageReference(input: string): ImageReference {
  if (input.length > 1024) throw new ImageReferenceError('length')
  const text = input.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  if (!text) throw new ImageReferenceError('empty')
  if (/[^\x21-\x7e]/.test(text) || text.includes('://') || text.includes('\\')) throw new ImageReferenceError('syntax')
  const pieces = text.split('@')
  if (pieces.length > 2) throw new ImageReferenceError('digest')
  const digest = pieces.length === 2 ? pieces[1] : null
  if (digest !== null && !/^(?:sha256:[0-9a-f]{64}|sha512:[0-9a-f]{128})$/.test(digest)) throw new ImageReferenceError('digest')
  let name = pieces[0], tag: string | null = null
  const colon = name.indexOf(':', name.lastIndexOf('/') + 1)
  // A colon before the final slash belongs to the registry, including IPv6.
  if (colon > name.lastIndexOf('/')) {
    tag = name.slice(colon + 1); name = name.slice(0, colon)
    if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(tag)) throw new ImageReferenceError('tag')
  }
  const slash = name.indexOf('/'), first = name.slice(0, slash)
  const explicitRegistry = slash !== -1 && (/[.:A-Z]/.test(first) || first.startsWith('[') || first === 'localhost')
  const registry = explicitRegistry ? registryName(first) : 'docker.io'
  let repository = explicitRegistry ? name.slice(slash + 1) : name
  if (!repository.split('/').every(part => /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*$/.test(part))) throw new ImageReferenceError('repository')
  if (registry === 'docker.io' && !repository.includes('/')) repository = `library/${repository}`
  const fullName = `${registry}/${repository}`
  if (fullName.length > 255) throw new ImageReferenceError('nameLength')
  if (tag === null && digest === null) tag = 'latest'
  const normalized = fullName + (tag === null ? '' : `:${tag}`) + (digest === null ? '' : `@${digest}`)
  const pullTarget = digest === null ? normalized : `${fullName}@${digest}`
  return { registry, repository, tag, digest, normalized, pullTarget }
}
