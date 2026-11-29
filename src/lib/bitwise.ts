export const bitWidths = [8, 16, 32, 64] as const
export const bitOperations = ['and', 'or', 'xor', 'not', 'shl', 'shr', 'sar'] as const
export type BitOperation = typeof bitOperations[number]
export type BitField = 'a' | 'b' | 'shift'
export class BitwiseError extends Error {
  constructor(public code: 'empty' | 'limit' | 'integer' | 'range' | 'shift' | 'settings', public field: BitField = 'a') { super(code) }
}

function parseWord(source: string, width: number, field: BitField) {
  if (source.length > 200) throw new BitwiseError('limit', field)
  const text = source.trim()
  if (!text) throw new BitwiseError('empty', field)
  if (!/^(?:-?[0-9]+|0[xX][0-9a-fA-F]+|0[bB][01]+)$/.test(text)) throw new BitwiseError('integer', field)
  const value = BigInt(text)
  if (value < -(1n << BigInt(width - 1)) || value >= (1n << BigInt(width))) throw new BitwiseError('range', field)
  return BigInt.asUintN(width, value)
}

/** Fixed-width bit patterns: negative decimal input uses two's complement. */
export function calculateBitwise(aText: string, bText: string, shiftText: string, width: number, operation: BitOperation) {
  if (!(bitWidths as readonly number[]).includes(width) || !bitOperations.includes(operation)) throw new BitwiseError('settings')
  const a = parseWord(aText, width, 'a')
  const binary = ['and', 'or', 'xor'].includes(operation)
  const shifting = ['shl', 'shr', 'sar'].includes(operation)
  const b = binary ? parseWord(bText, width, 'b') : undefined
  let shift: number | undefined
  if (shifting) {
    if (shiftText.length > 200) throw new BitwiseError('limit', 'shift')
    const text = shiftText.trim()
    if (!/^[0-9]+$/.test(text) || BigInt(text) > BigInt(width)) throw new BitwiseError('shift', 'shift')
    shift = Number(text)
  }
  let raw: bigint
  switch (operation) {
    case 'and': raw = a & b!; break
    case 'or': raw = a | b!; break
    case 'xor': raw = a ^ b!; break
    case 'not': raw = ~a; break
    case 'shl': raw = a << BigInt(shift!); break
    case 'shr': raw = a >> BigInt(shift!); break
    case 'sar': raw = BigInt.asIntN(width, a) >> BigInt(shift!); break
  }
  const unsigned = BigInt.asUintN(width, raw)
  return {
    width, operation, a: aText.trim(), b: b === undefined ? undefined : bText.trim(), shift,
    unsigned: unsigned.toString(), signed: BigInt.asIntN(width, unsigned).toString(),
    hex: '0x' + unsigned.toString(16).toUpperCase().padStart(width / 4, '0'),
    binary: '0b' + unsigned.toString(2).padStart(width, '0'),
  }
}
