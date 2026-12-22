export const maxRobotsTxtBytes = 512 * 1024
const maxTargetLength = 4096
const maxAgentLength = 128
const warningLimit = 5
const invalidUriText = /[^\u0080-\u{10FFFF}A-Za-z0-9._~!$&'()*+,;=:@/?%-]|%(?![\da-f]{2})|\p{Surrogate}/iu

export type RobotsInput = { text: string; agent: string; target: string }
type Rule = { directive: 'allow' | 'disallow'; pattern: string; line: number }
type Group = { agents: Set<string>; rules: Rule[]; hasRule: boolean }
type Warning = { line: number; code: 'syntax' | 'agent' | 'pattern' | 'outsideGroup' }
export type RobotsError = 'size' | 'encoding' | 'agent' | 'target'
export type RobotsReport = {
  agent: string
  path: string
  decision: 'allow' | 'disallow'
  group: 'specific' | 'wildcard' | 'none'
  reason: 'matched' | 'noMatch' | 'noGroup' | 'robotsFile'
  rule: Rule | null
  matchedRules: number
  warningCount: number
  warnings: Warning[]
}

export const robotsExample: RobotsInput = {
  text: 'User-agent: *\nDisallow: /draft/\nAllow: /draft/preview$',
  agent: 'ExampleBot',
  target: '/draft/preview',
}

function isProductToken(value: string): boolean {
  return value.length > 0 && !/[^A-Za-z_-]/.test(value)
}

function normalizeOctets(value: string): string {
  return value.replace(/%[\da-fA-F]{2}|[^\x00-\x7f]/gu, (part) => {
    if (!part.startsWith('%')) return encodeURIComponent(part)
    const char = String.fromCharCode(parseInt(part.slice(1), 16))
    return /^[A-Za-z0-9._~-]$/.test(char) ? char : part.toUpperCase()
  })
}

function targetPath(value: string): string | null {
  if (value.length > maxTargetLength) return null
  let [path] = value.trim().split('#', 1)
  if (!path.startsWith('/')) {
    const absolute = /^https?:\/\/([^/?]+)(.*)$/is.exec(path)
    if (!absolute || /[\s\\]/u.test(absolute[1]) || !URL.canParse(`https://${absolute[1]}`)) return null
    const tail = absolute[2]
    path = tail.startsWith('/') ? tail : `/${tail}`
  }
  if (invalidUriText.test(path)) return null
  return normalizeOctets(path.replaceAll('*', '%2A').replaceAll('$', '%24'))
}

function trimRecord(value: string): string {
  let start = 0
  let end = value.length
  while (value[start] === ' ' || value[start] === '\t') start++
  while (end > start && (value[end - 1] === ' ' || value[end - 1] === '\t')) end--
  return value.slice(start, end)
}

function parseRobots(text: string) {
  const groups: Group[] = []
  const warnings: Warning[] = []
  let warningCount = 0
  let group: Group | undefined
  const warn = (line: number, code: Warning['code']) => {
    warningCount++
    if (warnings.length < warningLimit) warnings.push({ line, code })
  }

  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)
  for (const [index, source] of lines.entries()) {
    const line = index + 1
    const entry = source.split('#', 1)[0]
    if (/^[\t ]*$/.test(entry)) continue
    const record = /^[\t ]*([a-z][a-z\d_-]*)[\t ]*:(.*)$/is.exec(entry)
    if (!record) {
      warn(line, 'syntax')
      continue
    }
    const directive = record[1].toLowerCase()
    const value = trimRecord(record[2])
    if (directive === 'user-agent') {
      if (value !== '*' && !isProductToken(value)) {
        warn(line, 'agent')
        continue
      }
      if (!group || group.hasRule) {
        group = { agents: new Set(), rules: [], hasRule: false }
        groups.push(group)
      }
      group.agents.add(value.toLowerCase())
    } else if (directive === 'allow' || directive === 'disallow') {
      if (!group) {
        warn(line, 'outsideGroup')
      } else if (value && (!value.startsWith('/') || invalidUriText.test(value))) {
        warn(line, 'pattern')
      } else {
        group.hasRule = true
        if (value) group.rules.push({ directive, pattern: value, line })
      }
    }
  }
  return { groups, warnings, warningCount }
}

// Keep each percent-encoded octet intact when finding the literals between wildcards.
function matchKey(value: string): string {
  return value.replace(/%([\dA-F]{2})/g, (_, hex: string) => String.fromCharCode(0x100 + parseInt(hex, 16)))
}

function matches(path: string, pattern: string): boolean {
  const anchored = pattern.endsWith('$')
  const key = matchKey(anchored ? pattern.slice(0, -1) : pattern)
  const [prefix, ...parts] = key.split('*')
  if (!path.startsWith(prefix)) return false
  if (!parts.length) return !anchored || path.length === prefix.length

  const suffix = anchored ? parts.pop()! : ''
  if (!path.endsWith(suffix)) return false
  const end = path.length - suffix.length
  let offset = prefix.length
  for (const part of parts) {
    if (!part) continue
    const match = path.indexOf(part, offset)
    if (match === -1) return false
    offset = match + part.length
  }
  return offset <= end
}

export function testRobotsTxt(input: RobotsInput): { ok: true; report: RobotsReport } | { ok: false; error: RobotsError } {
  if (input.text.length > maxRobotsTxtBytes || new TextEncoder().encode(input.text).length > maxRobotsTxtBytes) {
    return { ok: false, error: 'size' }
  }
  if (/\p{Surrogate}/u.test(input.text)) return { ok: false, error: 'encoding' }

  const agent = input.agent.trim()
  if (agent.length > maxAgentLength || !isProductToken(agent)) return { ok: false, error: 'agent' }
  const path = targetPath(input.target)
  if (path === null) return { ok: false, error: 'target' }

  const { groups, warnings, warningCount } = parseRobots(input.text)
  const product = agent.toLowerCase()
  const specific = groups.filter(group => group.agents.has(product))
  const active = specific.length ? specific : groups.filter(group => group.agents.has('*'))
  const group = specific.length ? 'specific' : active.length ? 'wildcard' : 'none'
  const robotsFile = path === '/robots.txt'
  const pathKey = matchKey(path)
  let rule: Rule | null = null
  let priority = 0
  let matchedRules = 0
  if (!robotsFile) {
    for (const { rules } of active) {
      for (const candidate of rules) {
        const normalized = normalizeOctets(candidate.pattern.replace(/\$(?!$)/g, '%24'))
        if (!matches(pathKey, normalized)) continue
        matchedRules++
        if (normalized.length > priority || (normalized.length === priority && rule?.directive === 'disallow' && candidate.directive === 'allow')) {
          rule = candidate
          priority = normalized.length
        }
      }
    }
  }
  return {
    ok: true,
    report: {
      agent, path, group, rule, matchedRules, warnings, warningCount,
      decision: rule?.directive ?? 'allow',
      reason: robotsFile ? 'robotsFile' : rule ? 'matched' : active.length ? 'noMatch' : 'noGroup',
    },
  }
}
