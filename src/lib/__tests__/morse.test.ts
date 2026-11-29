import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { convertMorse as convert, MorseError, MORSE_ALPHABET, MORSE_MAX_INPUT, MORSE_TEXT_EXAMPLE, MORSE_CODE_EXAMPLE, type MorseMode, type MorseErrorCode } from '../morse';

function fails(input: string, mode: MorseMode, code: MorseErrorCode, index = 0, point = '') {
  expect(() => convert(input, mode)).toThrow(MorseError);
  try { convert(input, mode); } catch (error) { expect(error).toMatchObject({ code, index, point }); }
}
describe('international Morse text conversion', () => {
  it('matches independently written alphabet and digit vectors', () => {
    const alphabet = '.- -... -.-. -.. . ..-. --. .... .. .--- -.- .-.. -- -. --- .--. --.- .-. ... - ..- ...- .-- -..- -.-- --..';
    const digits = '----- .---- ..--- ...-- ....- ..... -.... --... ---.. ----.';
    expect(convert('abcdefghijklmnopqrstuvwxyz', 'encode')).toEqual({ output: alphabet, symbols: 26, words: 1 });
    expect(convert(alphabet, 'decode').output).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(convert('0123456789', 'encode').output).toBe(digits);
    expect(convert(digits, 'decode').output).toBe('0123456789');
  });
  it('matches independent punctuation and message vectors', () => {
    const text = '.,:?\'-/()"=+@';
    const code = '.-.-.- --..-- ---... ..--.. .----. -....- -..-. -.--. -.--.- .-..-. -...- .-.-. .--.-.';
    expect(convert(text, 'encode').output).toBe(code);
    expect(convert(code, 'decode').output).toBe(text);
    expect(convert('Hello World', 'encode')).toEqual({ output: '.... . .-.. .-.. --- / .-- --- .-. .-.. -..', symbols: 10, words: 2 });
    expect(convert('... --- ...', 'decode').output).toBe('SOS');
    expect(convert(MORSE_TEXT_EXAMPLE, 'encode').output).toBe(MORSE_CODE_EXAMPLE);
    expect(convert(MORSE_CODE_EXAMPLE, 'decode').output).toBe(MORSE_TEXT_EXAMPLE);
  });
  it('normalizes ASCII whitespace and preserves literal slash characters', () => {
    expect(convert(' \t Sos\r\n\t help  \n', 'encode')).toEqual({ output: '... --- ... / .... . .-.. .--.', symbols: 7, words: 2 });
    expect(convert(' \t...\n---\r\n... \t / \n-..-.\t', 'decode')).toEqual({ output: 'SOS /', symbols: 4, words: 2 });
    expect(convert('/', 'encode').output).toBe('-..-.');
    expect(convert('-..-.', 'decode').output).toBe('/');
  });
  it.each(['', ' \t\r\n '])('rejects empty input %j in both directions', input => {
    fails(input, 'encode', 'empty'); fails(input, 'decode', 'empty');
  });
  it.each([
    ['é', 1, 'U+00E9'], ['ß', 1, 'U+00DF'], ['ﬀ', 1, 'U+FB00'], ['中文', 1, 'U+4E2D'],
    ['A😀', 2, 'U+1F600'], ['a\u0301', 2, 'U+0301'], ['hi!', 3, 'U+0021'],
    ['A\u00a0B', 2, 'U+00A0'], ['A\vB', 2, 'U+000B'], ['A\0', 2, 'U+0000'],
    [' SOS \n[', 7, 'U+005B'], ['\ud800', 1, 'U+D800'],
  ])('reports a precise unsupported code point without Unicode folding: %j', (input, index, point) => fails(input, 'encode', 'character', index as number, point as string));
  it.each(['......', '.../...', 'SOS', '···', '—', '...---...', '....!'])('rejects unknown or unseparated groups %s', input => fails(input, 'decode', 'token', 1));
  it('reports token offsets including word separators', () => fails('... / --- ......', 'decode', 'token', 4));
  it.each([['/', 1], ['/ ...', 1], ['... /', 2], ['... / / ---', 3], ['... / \n', 2]])('rejects empty words %j', (input, index) => fails(input as string, 'decode', 'separator', index as number));
  it('enforces the exact UTF-16 input bound in both directions', () => {
    const text = 'e'.repeat(MORSE_MAX_INPUT);
    expect(convert(text, 'encode').symbols).toBe(MORSE_MAX_INPUT);
    expect(convert(text, 'encode').output.length).toBe(MORSE_MAX_INPUT * 2 - 1);
    expect(convert('.'.padEnd(MORSE_MAX_INPUT, ' '), 'decode').output).toBe('E');
    expect(convert('?'.repeat(MORSE_MAX_INPUT), 'encode').output.length).toBe(MORSE_MAX_INPUT * 7 - 1);
    fails(text + 'e', 'encode', 'inputLimit');
    fails('.'.padEnd(MORSE_MAX_INPUT + 1, ' '), 'decode', 'inputLimit');
  });
  it('round trips random supported messages and checks symbol/word counts', () => {
    const character = fc.constantFrom(...Object.keys(MORSE_ALPHABET));
    const word = fc.array(character, { minLength: 1, maxLength: 40 }).map(letters => letters.join(''));
    fc.assert(fc.property(fc.array(word, { minLength: 1, maxLength: 30 }), words => {
      const encoded = convert(words.join('\t\n'), 'encode');
      expect(encoded.words).toBe(words.length);
      expect(encoded.symbols).toBe(words.join('').length);
      expect(convert(encoded.output, 'decode')).toEqual({ ...encoded, output: words.join(' ') });
    }), { numRuns: 300 });
  });
});
