/** RFC 9110 quality values and RFC 4647 basic language ranges, without registry validation. */
export type LanguagePreference = { range: string; quality: number; position: number; acceptable: boolean };
export type LanguageErrorCode = 'empty' | 'length' | 'count' | 'line' | 'range' | 'weight';
export class AcceptLanguageError extends Error {
  constructor(public code: LanguageErrorCode, public item = 0) { super(code); }
}
const ows = (value: string) => value.replace(/^[ \t]+|[ \t]+$/g, '');
export function analyzeAcceptLanguage(input: string) {
  if (input.length > 8192) throw new AcceptLanguageError('length');
  if (/[\x00-\x08\x0a-\x1f\x7f]/.test(input)) throw new AcceptLanguageError('line');
  const value = ows(input).replace(/^accept-language:[ \t]*/i, '');
  const items = value.split(',').map(ows).filter(Boolean);
  if (!items.length) throw new AcceptLanguageError('empty');
  if (items.length > 100) throw new AcceptLanguageError('count');
  const preferences: LanguagePreference[] = items.map((item, index) => {
    const parts = item.split(';'), range = ows(parts[0]).toLowerCase();
    if (!/^(?:\*|[a-z]{1,8}(?:-[a-z0-9]{1,8})*)$/.test(range)) throw new AcceptLanguageError('range', index + 1);
    let quality = 1000;
    if (parts.length > 1) {
      const match = parts.length === 2 && /^q=(0(?:\.[0-9]{0,3})?|1(?:\.0{0,3})?)$/i.exec(ows(parts[1]));
      if (!match) throw new AcceptLanguageError('weight', index + 1);
      quality = Math.round(Number(match[1]) * 1000);
    }
    return { range, quality: quality / 1000, position: index + 1, acceptable: quality > 0 };
  }).sort((a, b) => b.quality - a.quality || a.position - b.position);
  const normalizedHeader = 'Accept-Language: ' + preferences.map(({ range, quality }) => range + (quality === 1 ? '' : `;q=${quality}`)).join(', ');
  return { normalizedHeader, preferences };
}
