export const mailtoLimits = { to: 4000, cc: 4000, bcc: 4000, subject: 1000, body: 20000 } as const
export type MailtoField = keyof typeof mailtoLimits
export type MailtoInput = Record<MailtoField, string>
export class MailtoError extends Error {
  constructor(public code: 'required' | 'limit' | 'address' | 'control' | 'count' | 'unicode', public field: MailtoField) {
    super(code)
  }
}

// Encode RFC 3986 components, including characters encodeURIComponent leaves alone.
const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
const trim = (value: string) => value.replace(/^[ \t]+|[ \t]+$/g, '')

function addresses(value: string, field: MailtoField): string[] {
  if (!trim(value)) return []
  return value.split(',').map(part => {
    const address = normalizeMailbox(trim(part))
    if (!address) throw new MailtoError('address', field)
    return address
  })
}

export function normalizeMailbox(address: string): string | undefined {
  const at = address.lastIndexOf('@')
  const local = address.slice(0, at)
  const domain = address.slice(at + 1)
  if (at < 1 || address.length > 254 || local.length > 64 ||
    !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local) ||
    !domain || domain.length > 253 || !domain.split('.').every(label => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))) return
  return `${local}@${domain.toLowerCase()}`
}

export function buildMailto(input: MailtoInput, linkText: string) {
  for (const field of Object.keys(mailtoLimits) as MailtoField[]) {
    if (input[field].length > mailtoLimits[field]) throw new MailtoError('limit', field)
    // Header line breaks are forbidden; address fields allow padding tabs.
    const forbidden = field === 'body' ? /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/ : field === 'subject' ? /[\x00-\x1F\x7F]/ : /[\x00-\x08\x0A-\x1F\x7F]/
    if (forbidden.test(input[field])) throw new MailtoError('control', field)
    try { encode(input[field]) } catch { throw new MailtoError('unicode', field) }
  }
  const lists = { to: addresses(input.to, 'to'), cc: addresses(input.cc, 'cc'), bcc: addresses(input.bcc, 'bcc') }
  let recipientCount = 0
  for (const field of ['to', 'cc', 'bcc'] as const) {
    recipientCount += lists[field].length
    if (recipientCount > 100) throw new MailtoError('count', field)
  }
  if (!recipientCount) throw new MailtoError('required', 'to')
  const parameters: string[] = []
  for (const field of ['cc', 'bcc'] as const) if (lists[field].length) parameters.push(`${field}=${encode(lists[field].join(','))}`)
  if (input.subject) parameters.push(`subject=${encode(input.subject)}`)
  const body = input.body.replace(/\r\n|\r|\n/g, '\r\n')
  if (body) parameters.push(`body=${encode(body)}`)
  const to = lists.to.map(address => address.split('@').map(encode).join('@')).join(',')
  const uri = `mailto:${to}${parameters.length ? '?' + parameters.join('&') : ''}`
  return { uri, html: `<a href="${escapeHtml(uri)}">${escapeHtml(linkText)}</a>`, recipientCount, bytes: uri.length }
}
