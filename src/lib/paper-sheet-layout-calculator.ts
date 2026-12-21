export const paperLayoutFields = ['sheetWidth', 'sheetHeight', 'pieceWidth', 'pieceHeight', 'margin', 'gap'] as const
type PaperLayoutField = typeof paperLayoutFields[number]
export type PaperLayoutInput = Record<PaperLayoutField, string>

export const paperLayoutLimit = 5_000
export const paperPreviewLimit = 100
export const paperLayoutExample: PaperLayoutInput = {
  sheetWidth: '210', sheetHeight: '297', pieceWidth: '70', pieceHeight: '45', margin: '8', gap: '3',
}

const localizedDigits = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९０１２３４５６７８９'

function parseHundredths(value: string) {
  if (value.length > 32) return undefined
  const ascii = value.replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(localizedDigits.indexOf(digit) % 10))
  if (!/^(?:\d+(?:[.,٫．，]\d{1,2})?|[.,٫．，]\d{1,2})$/.test(ascii)) return undefined
  const [whole, fraction = ''] = ascii.split(/[.,٫．，]/)
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function calculatePaperLayout(input: PaperLayoutInput) {
  const dimensions = { sheetWidth: 0, sheetHeight: 0, pieceWidth: 0, pieceHeight: 0, margin: 0, gap: 0 }
  for (const field of paperLayoutFields) {
    const text = input[field].trim()
    if (!text) return { ok: false, error: 'required', field } as const
    const value = parseHundredths(text)
    const canBeZero = field === 'margin' || field === 'gap'
    if (value === undefined || value > paperLayoutLimit * 100 || (!canBeZero && value === 0)) {
      return { ok: false, error: canBeZero ? 'spacing' : 'dimension', field } as const
    }
    dimensions[field] = value
  }

  const { sheetWidth, sheetHeight, pieceWidth, pieceHeight, margin, gap } = dimensions
  const availableWidth = sheetWidth - 2 * margin
  const availableHeight = sheetHeight - 2 * margin
  if (availableWidth <= 0 || availableHeight <= 0) {
    return { ok: false, error: 'marginTooLarge', field: 'margin' } as const
  }

  function grid(width: number, height: number) {
    // Add one gap to remove the requirement for a gap after the last piece.
    const columns = Math.floor((availableWidth + gap) / (width + gap))
    const rows = Math.floor((availableHeight + gap) / (height + gap))
    return { columns, rows, count: columns * rows }
  }

  const original = grid(pieceWidth, pieceHeight)
  const rotated = grid(pieceHeight, pieceWidth)
  const bestOrientation = rotated.count > original.count ? 'rotated' : 'original'

  return {
    ok: true,
    report: {
      sheetWidthMm: sheetWidth / 100, sheetHeightMm: sheetHeight / 100,
      pieceWidthMm: pieceWidth / 100, pieceHeightMm: pieceHeight / 100,
      marginMm: margin / 100, gapMm: gap / 100,
      original, rotated,
      bestOrientation: original.count === 0 && rotated.count === 0 ? null : bestOrientation,
    },
  } as const
}

export type PaperLayoutReport = Extract<ReturnType<typeof calculatePaperLayout>, { ok: true }>['report']
