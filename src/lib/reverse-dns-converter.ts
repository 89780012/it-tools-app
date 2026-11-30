import { calculateIpv6Subnet } from './ipv6-subnet'

export type ReverseDnsErrorCode = 'length' | 'lines' | 'required' | 'entry'
export class ReverseDnsError extends Error {
  constructor(public code: ReverseDnsErrorCode, public line = 0) { super(code) }
}
export interface ReverseDnsEntry { address: string; reverse: string; version: 4 | 6 }

function ipv4(value: string): ReverseDnsEntry | undefined {
  const parts = value.split('.')
  if (parts.length !== 4 || parts.some(part => !/^(0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255)) return
  return { address: value, reverse: `${parts.reverse().join('.')}.in-addr.arpa.`, version: 4 }
}

function ipv6(value: string): ReverseDnsEntry | undefined {
  if (!value.includes(':') || !/^[0-9a-fA-F:.]+$/.test(value)) return
  try {
    const parsed = calculateIpv6Subnet(`${value}/128`)
    const hex = parsed.expanded.replaceAll(':', '')
    return { address: parsed.first, reverse: `${[...hex].reverse().join('.')}.ip6.arpa.`, version: 6 }
  } catch { return }
}

function convert(value: string): ReverseDnsEntry | undefined {
  const name = value.toLowerCase().replace(/\.$/, '')
  if (name.endsWith('.in-addr.arpa')) {
    return ipv4(name.slice(0, -13).split('.').reverse().join('.'))
  }
  if (name.endsWith('.ip6.arpa')) {
    const labels = name.slice(0, -9).split('.')
    if (labels.length !== 32 || labels.some(label => !/^[0-9a-f]$/.test(label))) return
    const hex = labels.reverse().join('')
    return ipv6(hex.match(/.{4}/g)!.join(':'))
  }
  return ipv4(value) ?? ipv6(value)
}

/** Exact host names only, not reverse zones or RFC 2317 delegations. No DNS requests. */
export function convertReverseDns(input: string): ReverseDnsEntry[] {
  if (input.length > 20000) throw new ReverseDnsError('length')
  const lines = input.split(/\r\n|\r|\n/)
  if (lines.length > 100) throw new ReverseDnsError('lines')
  const result: ReverseDnsEntry[] = []
  lines.forEach((raw, index) => {
    const value = raw.replace(/^[ \t]+|[ \t]+$/g, '')
    if (!value) return
    const entry = value.length <= 200 ? convert(value) : undefined
    if (!entry) throw new ReverseDnsError('entry', index + 1)
    result.push(entry)
  })
  if (!result.length) throw new ReverseDnsError('required')
  return result
}
