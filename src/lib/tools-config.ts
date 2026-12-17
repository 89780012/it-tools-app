import releases from './tool-releases.json' with { type: 'json' }

export interface Tool {
  id: string
  nameKey: string
  descriptionKey: string
  category: string
  path: string
  icon?: string
}

export interface ToolCategory {
  id: string
  nameKey: string
  descriptionKey: string
  icon?: string
  tools: Tool[]
}

function category(
  id: string,
  translationKey: string,
  icon: string,
  entries: [string, string][],
): ToolCategory {
  return {
    id,
    nameKey: `categories.${translationKey}`,
    descriptionKey: `categories.${translationKey}_desc`,
    icon,
    tools: entries.map(([toolId, toolIcon]) => ({
      id: toolId,
      nameKey: `tools.${toolId}.name`,
      descriptionKey: `tools.${toolId}.description`,
      category: id,
      path: `/tools/${toolId}`,
      icon: toolIcon,
    })),
  }
}

// Keep the shared navigation order and list tools from earliest to newest.
export const toolsConfig: ToolCategory[] = [
  category('developer', 'developer', 'code', [
    ['git-cheatsheet', 'git-branch'],
    ['linux-log-helper', 'terminal-square'],
    ['nginx-cheatsheet', 'server'],
    ['firewall-cheatsheet', 'shield'],
    ['regex-tester', 'code'],
    ['sql-formatter', 'database'],
    ['number-base-converter', 'binary'],
    ['data-to-sql', 'database'],
    ['chmod-calculator', 'shield'],
    ['semver-sorter', 'git-branch'],
    ['luhn-checker', 'hash'],
    ['isbn-converter', 'file-text'],
    ['roman-numeral-converter', 'hash'],
    ['geohash-converter', 'map-pin'],
    ['coordinate-distance-calculator', 'map-pin'],
    ['iban-validator', 'hash'],
    ['descriptive-statistics', 'hash'],
    ['fraction-calculator', 'hash'],
    ['modular-inverse-calculator', 'hash'],
    ['chinese-remainder-calculator', 'hash'],
    ['truth-table-generator', 'table'],
    ['dependency-sorter', 'git-branch'],
    ['uuid-inspector', 'fingerprint'],
    ['floating-point-converter', 'binary'],
    ['sql-in-list-builder', 'database'],
    ['bitwise-calculator', 'binary'],
    ['posix-path-resolver', 'file-text'],
    ['prime-factorization', 'hash'],
    ['gcd-lcm-calculator', 'hash'],
    ['combinations-permutations', 'hash'],
    ['integer-root', 'hash'],
    ['ulid-inspector', 'fingerprint'],
    ['spreadsheet-column-converter', 'table'],
    ['weighted-average-calculator', 'hash'],
    ['number-sequence-generator', 'hash'],
    ['pagination-calculator', 'table'],
    ['linear-regression-calculator', 'git-compare'],
    ['coordinate-format-converter', 'map-pin'],
    ['geojson-bbox-calculator', 'map-pin'],
    ['web-mercator-tile-calculator', 'map-pin'],
    ['encoded-polyline-converter', 'map-pin'],
    ['gpx-to-geojson', 'map-pin'],
    ['dice-probability-calculator', 'hash'],
    ['voltage-divider-calculator', 'hash'],
    ['resistor-color-code-calculator', 'hash'],
    ['rc-time-constant-calculator', 'clock-8'],
    ['xml-sitemap-inspector', 'file-code'],
    ['unit-price-comparator', 'hash'],
    ['sla-availability-calculator', 'clock-8'],
    ['break-even-calculator', 'hash'],
    ['loan-amortization-calculator', 'table'],
    ['confusion-matrix-calculator', 'table'],
    ['ab-test-sample-size-calculator', 'table'],
  ]),
  category('json-converters', 'json_converters', 'file-code', [
    ['json-to-csv', 'table'],
    ['json-to-yaml', 'file-text'],
    ['json-to-xml', 'file-code'],
    ['xml-to-json', 'file-input'],
    ['csv-to-json', 'file-json'],
    ['yaml-to-json', 'file-json'],
    ['json-to-toml', 'file-cog'],
    ['toml-to-json', 'file-json'],
    ['yaml-to-toml', 'file-cog'],
    ['toml-to-yaml', 'file-text'],
    ['yaml-formatter', 'file-text'],
    ['xml-formatter', 'file-code'],
    ['csv-table-editor', 'table'],
    ['json-lines-converter', 'file-json'],
    ['ini-json-converter', 'file-cog'],
    ['csv-pivot-table', 'table'],
    ['csv-join', 'table'],
    ['csv-splitter', 'table'],
    ['csv-unpivot', 'table'],
    ['csv-column-profiler', 'table'],
  ]),
  category('json-tools', 'json_tools', 'file-json', [
    ['json-formatter', 'code'],
    ['json-visualizer', 'eye'],
    ['json-generator', 'database'],
    ['json-diff', 'git-compare'],
    ['json-key-fixer', 'file-diff'],
    ['jsonpath-query', 'file-json'],
    ['json-schema-validator', 'shield-check'],
    ['json-merge-patch', 'file-json'],
    ['i18n-json-translator', 'languages'],
    ['json-pointer', 'file-json'],
    ['json-patch', 'file-json'],
    ['json-key-sorter', 'file-json'],
    ['json-flatten', 'file-json'],
    ['json-duplicate-keys', 'file-json'],
    ['jsonl-schema-generator', 'file-json'],
  ]),
  category('image', 'image', 'grid-3x3', [
    ['qr-code-generator', 'qr-code'],
    ['svg-placeholder-generator', 'square-dashed'],
    ['base64-file-converter', 'file-code'],
    ['icon-designer', 'palette'],
    ['image-to-dot-matrix', 'grid-3x3'],
    ['image-compressor', 'file-input'],
    ['qr-code-reader', 'qr-code'],
    ['aspect-ratio-calculator', 'square-dashed'],
    ['screen-pixel-density', 'grid-3x3'],
    ['video-bitrate-calculator', 'file-input'],
    ['smpte-timecode-converter', 'clock-8'],
    ['png-chunk-inspector', 'file-input'],
    ['wav-file-inspector', 'file-input'],
    ['png-sprite-sheet-generator', 'grid-3x3'],
    ['webp-animation-inspector', 'file-input'],
    ['png-to-ico', 'file-input'],
    ['image-palette-extractor', 'palette'],
    ['wav-audio-trimmer', 'scissors'],
    ['png-dpi-editor', 'file-input'],
  ]),
  category('generators', 'generators', 'code', [
    ['password-generator', 'key'],
    ['uuid-generator', 'fingerprint'],
    ['json-to-types', 'file-code'],
  ]),
  category('docker', 'docker', 'box', [
    ['docker-run-to-compose', 'box'],
    ['docker-cheatsheet', 'terminal'],
    ['docker-image-reference', 'box'],
  ]),
  category('text', 'text', 'file-text', [
    ['base64-encoder-decoder', 'code-xml'],
    ['url-encoder-decoder', 'link'],
    ['hex-encoder-decoder', 'hexagon'],
    ['binary-encoder-decoder', 'binary'],
    ['text-diff', 'git-compare'],
    ['text-batch-processor', 'file-text'],
    ['string-escape', 'code-xml'],
    ['text-set-operations', 'git-compare'],
    ['unicode-normalizer', 'type'],
    ['base32-encoder-decoder', 'code-xml'],
    ['quoted-printable', 'code-xml'],
    ['base58-encoder-decoder', 'code-xml'],
    ['morse-code-translator', 'binary'],
    ['email-header-decoder', 'file-text'],
    ['unicode-inspector', 'type'],
    ['levenshtein-calculator', 'git-compare'],
    ['srt-time-shifter', 'clock-8'],
    ['ascii85-converter', 'code-xml'],
    ['bencode-decoder', 'code-xml'],
    ['cobs-converter', 'binary'],
    ['html-entity-converter', 'code-xml'],
    ['srt-to-webvtt', 'file-text'],
    ['word-frequency-counter', 'type'],
  ]),
  category('crypto', 'crypto', 'shield', [
    ['md5-hash', 'fingerprint'],
    ['sha256-hash', 'shield-check'],
    ['sha1-hash', 'scan-line'],
    ['aes-encrypt-decrypt', 'lock'],
    ['jwt-decoder', 'key'],
    ['rsa-encrypt-decrypt', 'key-round'],
    ['hmac-generator', 'shield-ellipsis'],
    ['nginx-certificate-generator', 'shield-check'],
    ['certificate-parser', 'shield-check'],
    ['file-hash', 'fingerprint'],
    ['totp-generator', 'key'],
    ['sri-generator', 'shield-check'],
    ['crc-calculator', 'fingerprint'],
    ['pbkdf2-generator', 'key'],
    ['hkdf-generator', 'key'],
  ]),
  category('network', 'network', 'server', [
    ['ip-lookup', 'map-pin'],
    ['url-parser', 'link'],
    ['subnet-calculator', 'server'],
    ['dns-lookup', 'server'],
    ['tls-checker', 'shield-check'],
    ['ipv6-subnet-calculator', 'server'],
    ['ipv4-cidr-aggregator', 'server'],
    ['mac-address-converter', 'server'],
    ['idn-converter', 'languages'],
    ['transfer-time-calculator', 'clock-8'],
    ['ipv4-cidr-subtractor', 'server'],
    ['reverse-dns-converter', 'server'],
    ['spf-record-analyzer', 'shield-check'],
  ]),
  category('time', 'time', 'clock-8', [
    ['time-converter', 'history'],
    ['cron-expression-parser', 'clock-8'],
    ['date-duration-calculator', 'clock-8'],
    ['iso-week-calculator', 'clock-8'],
    ['iso-duration-converter', 'clock-8'],
    ['icalendar-event-generator', 'clock-8'],
    ['time-zone-meeting-planner', 'clock-8'],
  ]),
  category('api', 'api', 'terminal', [
    ['curl-converter', 'terminal'],
    ['stream-debugger', 'terminal'],
    ['http-header-parser', 'file-text'],
    ['cache-control-analyzer', 'clock-8'],
    ['content-disposition-parser', 'file-text'],
    ['http-range-parser', 'file-text'],
    ['accept-language-analyzer', 'languages'],
    ['etag-checker', 'git-compare'],
    ['retry-after-calculator', 'clock-8'],
    ['hsts-analyzer', 'shield-check'],
    ['content-type-parser', 'file-text'],
    ['basic-auth-converter', 'key'],
    ['cookie-parser', 'file-text'],
    ['http-link-parser', 'link'],
    ['har-analyzer', 'file-text'],
    ['url-query-inspector', 'link'],
  ]),
  category('frontend', 'frontend', 'palette', [
    ['color-converter', 'palette'],
    ['markdown-preview', 'file-text'],
    ['css-formatter', 'file-code'],
    ['color-contrast-checker', 'eye'],
    ['css-clamp-generator', 'type'],
    ['css-cubic-bezier', 'code'],
    ['css-box-shadow-generator', 'square-dashed'],
    ['css-gradient-generator', 'palette'],
    ['css-border-radius-generator', 'square-dashed'],
    ['mailto-link-builder', 'link'],
    ['data-url-parser', 'file-code'],
    ['css-transform-matrix', 'grid-3x3'],
    ['css-grid-areas-generator', 'grid-3x3'],
    ['css-unicode-range-generator', 'type'],
    ['css-flexbox-generator', 'grid-3x3'],
    ['svg-viewbox-calculator', 'square-dashed'],
  ]),
]

export const allTools = toolsConfig.flatMap((group) => group.tools)

// Temporarily hide the translation entry until its API is configured.
// Keep the complete catalog above so existing routes and saved preferences survive.
const hiddenToolIds = new Set(['i18n-json-translator'])
// Release records are newest first. Tools recorded by the publisher follow the historical catalog.
const releaseOrder = new Map(releases.map(({ id }, index) => [id, releases.length - index]))
const compareReleaseOrder = (left: Tool, right: Tool) =>
  (releaseOrder.get(left.id) ?? 0) - (releaseOrder.get(right.id) ?? 0)

export const visibleToolsConfig = toolsConfig
  .map((group) => ({
    ...group,
    tools: group.tools.filter((tool) => !hiddenToolIds.has(tool.id)).sort(compareReleaseOrder),
  }))
  .filter((group) => group.tools.length > 0)
export const visibleTools = visibleToolsConfig.flatMap((group) => group.tools).sort(compareReleaseOrder)
