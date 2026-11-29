export type EtagErrorCode = 'limit' | 'current' | 'header' | 'count';
export class EtagError extends Error {
  constructor(public code: EtagErrorCode) { super(code); }
}
export type EntityTag = { raw: string; opaque: string; weak: boolean };
const tagPattern = /^(W\/)?"([\x21\x23-\x7e\x80-\xff]*)"$/;
const ows = (text: string) => text.replace(/^[ \t]+|[ \t]+$/g, '');
function tag(text: string, code: EtagErrorCode): EntityTag {
  const match = tagPattern.exec(text);
  if (!match || match[0] !== text || text.length > 512) throw new EtagError(code);
  return { raw: text, opaque: match[2], weak: !!match[1] };
}
export function parseEtagList(input: string): '*' | EntityTag[] {
  if (input.length > 8192) throw new EtagError('limit');
  const text = ows(input);
  if (text === '*') return '*';
  // Commas inside quoted opaque tags are data, never list separators.
  const parts: string[] = []; let start = 0, quoted = false;
  for (let index = 0; index < text.length; index++) {
    if (text[index] === '"') quoted = !quoted;
    if (text[index] === ',' && !quoted) { parts.push(text.slice(start, index)); start = index + 1; }
  }
  parts.push(text.slice(start));
  if (parts.length > 100) throw new EtagError('count');
  return parts.map(part => tag(ows(part), 'header'));
}
export function checkEtag(currentInput: string, headerInput: string, condition: 'if-match' | 'if-none-match', method: 'GET' | 'HEAD' | 'OTHER', exists: boolean) {
  if (currentInput.length > 8192 || headerInput.length > 8192) throw new EtagError('limit');
  const current = exists ? tag(ows(currentInput), 'current') : null;
  const candidates = parseEtagList(headerInput);
  const comparison = condition === 'if-match' ? 'strong' : 'weak';
  const matches = candidates === '*' ? [] : candidates.filter(candidate => current && candidate.opaque === current.opaque && (comparison === 'weak' || (!candidate.weak && !current.weak)));
  const matched = candidates === '*' ? exists : matches.length > 0;
  const satisfied = condition === 'if-match' ? matched : !matched;
  const outcome = satisfied ? 'proceed' : condition === 'if-none-match' && method !== 'OTHER' ? 'notModified' : 'preconditionFailed';
  return { current: current?.raw ?? null, exists, condition, method, comparison, wildcard: candidates === '*', candidates: candidates === '*' ? [] : candidates.map(candidate => candidate.raw), matches: matches.map(candidate => candidate.raw), matched, satisfied, outcome, status: outcome === 'notModified' ? 304 : outcome === 'preconditionFailed' ? 412 : null };
}
