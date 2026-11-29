export type HttpRangeErrorCode = 'empty' | 'inputLimit' | 'size' | 'syntax' | 'order' | 'rangeLimit' | 'digits';
export class HttpRangeError extends Error {
  constructor(public code: HttpRangeErrorCode, public index = 0) { super(code); }
}
export interface ResolvedRange { request: string; start: string; end: string; length: string; contentRange: string }
export interface HttpRangeResult {
  size: string;
  status: 206 | 416;
  ranges: ResolvedRange[];
  unsatisfied: string[];
  selectedBytes: string;
  contentRange: string | null;
}
export const HTTP_RANGE_EXAMPLE = 'Range: bytes=0-499, 9500-, -250';
export function analyzeHttpRange(input: string, sizeInput: string): HttpRangeResult {
  if (input.length > 2000) throw new HttpRangeError('inputLimit');
  if (sizeInput.length > 100 || !/^\d{1,30}$/.test(sizeInput.trim())) throw new HttpRangeError('size');
  const size = BigInt(sizeInput.trim());
  if (!input.trim()) throw new HttpRangeError('empty');
  if (/[\x00-\x08\x0a-\x1f\x7f]/.test(input)) throw new HttpRangeError('syntax');
  const field = input.trim().replace(/^Range:[ \t]*/i, '');
  const match = /^bytes=(.+)$/i.exec(field);
  if (!match) throw new HttpRangeError('syntax');
  const items = match[1].split(',');
  if (items.length > 50) throw new HttpRangeError('rangeLimit');
  const ranges: ResolvedRange[] = [], unsatisfied: string[] = [];
  let total = 0n;
  items.forEach((item, position) => {
    const request = item.trim(), parts = /^(\d*)-(\d*)$/.exec(request), index = position + 1;
    if (!parts || (!parts[1] && !parts[2])) throw new HttpRangeError('syntax');
    if (parts[1].length > 30 || parts[2].length > 30) throw new HttpRangeError('digits', index);
    let start: bigint, end: bigint;
    if (!parts[1]) {
      const suffix = BigInt(parts[2]);
      if (suffix === 0n || size === 0n) { unsatisfied.push(request); return; }
      start = suffix >= size ? 0n : size - suffix;
      end = size - 1n;
    } else {
      start = BigInt(parts[1]);
      const requestedEnd = parts[2] ? BigInt(parts[2]) : null;
      // Reversed intervals are invalid, even when the start is past EOF.
      if (requestedEnd !== null && requestedEnd < start) throw new HttpRangeError('order', index);
      if (start >= size) { unsatisfied.push(request); return; }
      end = requestedEnd === null || requestedEnd >= size ? size - 1n : requestedEnd;
    }
    const length = end - start + 1n;
    total += length;
    ranges.push({ request, start: String(start), end: String(end), length: String(length), contentRange: `bytes ${start}-${end}/${size}` });
  });
  return {
    size: String(size), status: ranges.length ? 206 : 416, ranges, unsatisfied, selectedBytes: String(total),
    contentRange: !ranges.length ? `bytes */${size}` : ranges.length === 1 ? ranges[0].contentRange : null,
  };
}
