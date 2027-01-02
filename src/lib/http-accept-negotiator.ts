import { ContentTypeError, parseContentType, parseMediaRange } from './content-type'
import { trimHttpWhitespace } from './http-headers'

export const acceptLimits = { characters: 8192, ranges: 50, offers: 24 }
export const acceptExample = {
  header: 'Accept: text/html;q=0, application/json;q=0.9, text/*;q=0.7, */*;q=0.1',
  offers: 'text/html; charset=utf-8\ntext/plain; charset=utf-8\napplication/json\nimage/png',
}

type AcceptError =
  | { field: 'header'; code: 'length' | 'headerFormat' | 'rangeLimit' }
  | { field: 'header'; code: 'rangeSyntax' | 'weight'; position: number }
  | { field: 'offers'; code: 'length' | 'offersRequired' | 'offerLimit' }
  | { field: 'offers'; code: 'offerSyntax'; position: number }

type Range = ReturnType<typeof parseMediaRange>
type OfferResult = {
  line: number
  mediaType: string
  matchedRange: string | null
  quality: number | null
}

export type AcceptReport = {
  accept: string | null
  preferredLine: number | null
  offers: OfferResult[]
}

type Result = { ok: true; report: AcceptReport } | { ok: false; error: AcceptError }

function invalid(error: AcceptError): Result {
  return { ok: false, error }
}

function splitRanges(source: string) {
  const ranges: string[] = []
  let start = 0
  let quoted = false
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (char === '\\' && quoted) index++
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) {
      ranges.push(source.slice(start, index))
      start = index + 1
    }
  }
  ranges.push(source.slice(start))
  return ranges.map(trimHttpWhitespace).filter(Boolean)
}

function specificity(range: Range) {
  return range.type === '*' ? 0 : range.subtype === '*' ? 1 : 2
}

function governingRange(offer: ReturnType<typeof parseContentType>, ranked: Range[]) {
  const parameters = new Map(offer.parameters.map(({ name, value }) => [name, value]))
  return ranked.find(range =>
    (range.type === '*' || range.type === offer.type) &&
    (range.subtype === '*' || range.subtype === offer.subtype) &&
    range.parameters.every(({ name, value }) => {
      const actual = parameters.get(name)
      return name === 'charset' ? actual?.toLowerCase() === value.toLowerCase() : actual === value
    }),
  )
}

export function negotiateAccept(header: string, offers: string): Result {
  if (header.length > acceptLimits.characters) return invalid({ field: 'header', code: 'length' })
  if (/[^\x20-\x7e\t]/.test(header)) return invalid({ field: 'header', code: 'headerFormat' })
  const accept = trimHttpWhitespace(header) || null
  const items = accept === null ? ['*/*'] : splitRanges(accept.replace(/^Accept:/i, ''))
  if (items.length > acceptLimits.ranges) return invalid({ field: 'header', code: 'rangeLimit' })
  const ranges: Range[] = []
  for (const [index, item] of items.entries()) {
    try {
      ranges.push(parseMediaRange(item))
    } catch (error) {
      if (!(error instanceof ContentTypeError)) throw error
      return invalid({ field: 'header', code: error.code === 'weight' ? 'weight' : 'rangeSyntax', position: index + 1 })
    }
  }
  // Stable sorting keeps the first header entry when specificity is equal.
  ranges.sort((a, b) => specificity(b) - specificity(a) || b.parameters.length - a.parameters.length)

  if (offers.length > acceptLimits.characters) return invalid({ field: 'offers', code: 'length' })
  const lines = offers.split(/\r\n|\n/).map((text, index) => ({ text: trimHttpWhitespace(text), line: index + 1 }))
    .filter(({ text }) => text.length > 0)
  if (lines.length === 0) return invalid({ field: 'offers', code: 'offersRequired' })
  if (lines.length > acceptLimits.offers) return invalid({ field: 'offers', code: 'offerLimit' })
  const results: OfferResult[] = []
  let preferredLine: number | null = null
  let bestQuality = 0
  for (const { line, text } of lines) {
    try {
      const offer = parseContentType(text)
      const match = governingRange(offer, ranges)
      const quality = match?.quality ?? null
      results.push({ line, mediaType: offer.normalized, matchedRange: match?.normalized ?? null, quality })
      if (quality !== null && quality > bestQuality) {
        preferredLine = line
        bestQuality = quality
      }
    } catch (error) {
      if (!(error instanceof ContentTypeError)) throw error
      return invalid({ field: 'offers', code: 'offerSyntax', position: line })
    }
  }
  return { ok: true, report: { accept, preferredLine, offers: results } }
}
