import { validateIPv4, validateIPv6 } from './ip-utils'

export type SpfErrorCode =
  | 'required'
  | 'inputLimit'
  | 'termLimit'
  | 'lineBreak'
  | 'version'
  | 'syntax'
  | 'domain'
  | 'ip4'
  | 'ip6'
  | 'cidr'
  | 'duplicateModifier'

export class SpfRecordError extends Error {
  constructor(public code: SpfErrorCode, public term = 0) {
    super(code)
  }
}

export interface SpfTerm {
  term: string
  qualifier: '+' | '-' | '~' | '?'
  mechanism: string
  argument: string
  dnsLookupCost: number
}

export interface SpfModifier {
  term: string
  modifier: string
  value: string
  dnsLookupCost: number
}

export interface SpfAnalysis {
  record: string
  mechanisms: SpfTerm[]
  modifiers: SpfModifier[]
  directDnsLookupTerms: number
  warnings: string[]
}

export const SPF_EXAMPLE = 'v=spf1 ip4:192.0.2.0/24 include:_spf.example.net ~all'

const dnsLookupMechanisms = new Set(['a', 'mx', 'ptr', 'include', 'exists'])

function validDomainSpec(value: string): boolean {
  if (!value || value.length > 253 || /[^\x21-\x7e]/.test(value)) return false

  const withMacrosReplaced = value
    .replace(/%\{[slodipvh][0-9]*r?[.\-+,]*\}/gi, 'x')
    .replace(/%%|%_|%-/g, 'x')
  const domain = withMacrosReplaced.endsWith('.')
    ? withMacrosReplaced.slice(0, -1)
    : withMacrosReplaced
  if (!domain || domain.length > 253) return false

  return domain.split('.').every(label =>
    label.length > 0 && label.length <= 63 &&
    /^[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?$/i.test(label),
  )
}

function parseCidr(value: string, max: number, term: number): void {
  if (!/^\d{1,3}$/.test(value) || Number(value) > max) throw new SpfRecordError('cidr', term)
}

function parseDualCidr(value: string, term: number): string {
  const match = /^(.*?)(?:\/(\d+))?(?:\/\/(\d+))?$/.exec(value)
  if (!match) throw new SpfRecordError('syntax', term)
  if (match[2] !== undefined) parseCidr(match[2], 32, term)
  if (match[3] !== undefined) parseCidr(match[3], 128, term)
  return match[1]
}

function parseIpNetwork(value: string, version: 4 | 6, term: number): void {
  const [address, ...suffix] = value.split('/')
  if (suffix.length > 1 || !address) throw new SpfRecordError(version === 4 ? 'ip4' : 'ip6', term)
  const valid = version === 4
    ? validateIPv4(address) && !/(?:^|\.)0\d/.test(address)
    : /^[\da-f:.]+$/i.test(address) && validateIPv6(address)
  if (!valid) {
    throw new SpfRecordError(version === 4 ? 'ip4' : 'ip6', term)
  }
  if (suffix.length) parseCidr(suffix[0], version === 4 ? 32 : 128, term)
}

function parseMechanism(rawTerm: string, position: number): SpfTerm {
  let term = rawTerm
  let qualifier: SpfTerm['qualifier'] = '+'
  if ('+-~?'.includes(term[0])) {
    qualifier = term[0] as SpfTerm['qualifier']
    term = term.slice(1)
  }

  const match = /^(all|include|a|mx|ptr|ip4|ip6|exists)(?=[:/]|$)(.*)$/i.exec(term)
  if (!match) throw new SpfRecordError('syntax', position)
  const mechanism = match[1].toLowerCase()
  const suffix = match[2]
  let argument = ''

  if (mechanism === 'all') {
    if (suffix) throw new SpfRecordError('syntax', position)
  } else if (mechanism === 'ip4' || mechanism === 'ip6') {
    if (!suffix.startsWith(':') || suffix.length === 1) throw new SpfRecordError('syntax', position)
    argument = suffix.slice(1)
    parseIpNetwork(argument, mechanism === 'ip4' ? 4 : 6, position)
  } else if (mechanism === 'a' || mechanism === 'mx') {
    if (suffix && !suffix.startsWith(':') && !suffix.startsWith('/')) throw new SpfRecordError('syntax', position)
    const value = suffix.startsWith(':') ? suffix.slice(1) : suffix
    argument = parseDualCidr(value, position)
    if (suffix.startsWith(':') && !validDomainSpec(argument)) throw new SpfRecordError('domain', position)
    if (suffix.startsWith('/') && argument) throw new SpfRecordError('syntax', position)
  } else if (mechanism === 'ptr') {
    if (suffix && !suffix.startsWith(':')) throw new SpfRecordError('syntax', position)
    argument = suffix ? suffix.slice(1) : ''
    if (suffix && !validDomainSpec(argument)) throw new SpfRecordError('domain', position)
  } else {
    if (!suffix.startsWith(':')) throw new SpfRecordError('syntax', position)
    argument = suffix.slice(1)
    if (!validDomainSpec(argument)) throw new SpfRecordError('domain', position)
  }

  return {
    term: rawTerm,
    qualifier,
    mechanism,
    argument,
    dnsLookupCost: dnsLookupMechanisms.has(mechanism) ? 1 : 0,
  }
}

export function analyzeSpfRecord(input: string): SpfAnalysis {
  if (input.length > 4096) throw new SpfRecordError('inputLimit')
  if (!input.trim()) throw new SpfRecordError('required')
  if (/[\r\n\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(input)) throw new SpfRecordError('lineBreak')

  const tokens = input.trim().split(/[\t ]+/)
  if (tokens.length > 101) throw new SpfRecordError('termLimit')
  if (tokens[0].toLowerCase() !== 'v=spf1') throw new SpfRecordError('version')

  const mechanisms: SpfTerm[] = []
  const modifiers: SpfModifier[] = []
  const modifierNames = new Set<string>()

  for (const [index, token] of tokens.slice(1).entries()) {
    const position = index + 2
    const modifier = /^([a-z][a-z0-9._-]*)=(.*)$/i.exec(token)
    if (modifier) {
      const name = modifier[1].toLowerCase()
      const value = modifier[2]
      if (modifierNames.has(name)) throw new SpfRecordError('duplicateModifier', position)
      modifierNames.add(name)
      if (name === 'redirect' || name === 'exp') {
        if (!validDomainSpec(value)) throw new SpfRecordError('domain', position)
      }
      modifiers.push({
        term: token,
        modifier: name,
        value,
        dnsLookupCost: name === 'redirect' ? 1 : 0,
      })
      continue
    }
    mechanisms.push(parseMechanism(token, position))
  }

  const directDnsLookupTerms = mechanisms.reduce((sum, item) => sum + item.dnsLookupCost, 0)
    + modifiers.reduce((sum, item) => sum + item.dnsLookupCost, 0)
  const warnings: string[] = []
  const firstAll = mechanisms.findIndex(item => item.mechanism === 'all')
  if (firstAll >= 0 && firstAll < mechanisms.length - 1) warnings.push('allNotLast')
  if (mechanisms.filter(item => item.mechanism === 'all').length > 1) warnings.push('multipleAll')
  if (mechanisms.some(item => item.mechanism === 'ptr')) warnings.push('deprecatedPtr')
  if (directDnsLookupTerms > 10) warnings.push('lookupLimit')
  if (firstAll < 0 && !modifiers.some(item => item.modifier === 'redirect')) warnings.push('missingFallback')
  if (mechanisms.some(item => item.mechanism === 'all' && (item.qualifier === '+' || item.qualifier === '?'))) {
    warnings.push('permissiveAll')
  }

  return {
    record: input.trim().replace(/[\t ]+/g, ' '),
    mechanisms,
    modifiers,
    directDnsLookupTerms,
    warnings,
  }
}
