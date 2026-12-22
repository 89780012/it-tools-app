import { escapeContentText, serializeContentLines } from './content-lines'
import { normalizeMailbox } from './mailto'

export const vcardLimits = {
  displayName: 200, givenName: 200, familyName: 200, organization: 200, title: 200,
  email: 254, phone: 100, website: 2048, note: 2000,
} as const

export type VCardField = keyof typeof vcardLimits
export type VCardInput = Record<VCardField, string>
export const vcardFields = Object.keys(vcardLimits) as VCardField[]
export const emptyVCard: VCardInput = {
  displayName: '', givenName: '', familyName: '', organization: '', title: '',
  email: '', phone: '', website: '', note: '',
}

type VCardError =
  | { field: VCardField; code: 'invalidText' }
  | { field: VCardField; code: 'length'; limit: number }
  | { field: 'displayName'; code: 'required' }
  | { field: 'email'; code: 'email' }
  | { field: 'phone'; code: 'phone' }
  | { field: 'website'; code: 'website' }

type VCardResult = { ok: true; value: string } | { ok: false; error: VCardError }

const forbiddenText = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uD800-\uDFFF]/u

function websiteUri(value: string): string | undefined {
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1]
  if (!authority || authority.includes('@') || /[\s\\]|%(?![\da-f]{2})/i.test(value)) return
  try {
    const url = new URL(value)
    const suffix = url.href.slice(url.origin.length)
    const fragmentStart = suffix.indexOf('#')
    const pathAndQuery = fragmentStart < 0 ? suffix : suffix.slice(0, fragmentStart)
    const fragment = fragmentStart < 0 ? '' : suffix.slice(fragmentStart)
    const encode = (part: string) => part.replace(/[^A-Za-z0-9\-._~:/?@!$&'()*+,;=%]/g, encodeURIComponent)
    return url.origin + encode(pathAndQuery) + (fragment ? '#' + encode(fragment.slice(1)) : '')
  } catch {
    return undefined
  }
}

export function generateVCard(input: VCardInput): VCardResult {
  const values = { ...input }
  for (const field of vcardFields) {
    const text = input[field]
    if (text.length > vcardLimits[field]) {
      return { ok: false, error: { code: 'length', field, limit: vcardLimits[field] } }
    }
    if (forbiddenText.test(text) || (field !== 'note' && /[\r\n]/.test(text))) {
      return { ok: false, error: { code: 'invalidText', field } }
    }
    values[field] = text.trim()
    if (field === 'displayName' && !values.displayName) {
      return { ok: false, error: { code: 'required', field } }
    }
  }

  const { displayName, givenName, familyName, organization, title, phone } = values
  const email = normalizeMailbox(values.email)
  if (values.email && !email) return { ok: false, error: { code: 'email', field: 'email' } }
  if (phone && !/\p{Nd}/u.test(phone)) return { ok: false, error: { code: 'phone', field: 'phone' } }
  const website = values.website ? websiteUri(values.website) : undefined
  if (values.website && !website) return { ok: false, error: { code: 'website', field: 'website' } }

  const lines = ['BEGIN:VCARD', 'VERSION:4.0', 'FN:' + escapeContentText(displayName)]
  if (givenName || familyName) lines.push(`N:${escapeContentText(familyName)};${escapeContentText(givenName)};;;`)
  if (organization) lines.push('ORG:' + escapeContentText(organization))
  if (title) lines.push('TITLE:' + escapeContentText(title))
  if (email) lines.push('EMAIL:' + escapeContentText(email))
  if (phone) lines.push('TEL;VALUE=text:' + escapeContentText(phone))
  if (website) lines.push('URL:' + website)
  if (values.note) lines.push('NOTE:' + escapeContentText(input.note))
  lines.push('END:VCARD')
  return { ok: true, value: serializeContentLines(lines) }
}
