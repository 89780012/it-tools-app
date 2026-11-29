export const MORSE_MAX_INPUT = 50_000;
// International Morse alphabet and punctuation from ITU-R M.1677.
// Procedural signals and national alphabets deliberately have no aliases here.
export const MORSE_ALPHABET: Readonly<Record<string, string>> = Object.freeze({
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.',
  H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.',
  O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-',
  V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
  '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', ':': '---...', '?': '..--..', "'": '.----.',
  '-': '-....-', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '"': '.-..-.',
  '=': '-...-', '+': '.-.-.', '@': '.--.-.',
});
const FROM_MORSE = new Map(Object.entries(MORSE_ALPHABET).map(([letter, code]) => [code, letter]));
export type MorseMode = 'encode' | 'decode';
export type MorseErrorCode = 'empty' | 'inputLimit' | 'character' | 'token' | 'separator';
export class MorseError extends Error {
  constructor(public code: MorseErrorCode, public index = 0, public point = '') { super(code); }
}
export interface MorseResult { output: string; symbols: number; words: number }
// Examples only use supported characters. A literal slash is -..-.; a standalone
// slash in encoded output is our textual convention for an inter-word gap.
export const MORSE_TEXT_EXAMPLE = 'SOS / HELP 123?';
export const MORSE_CODE_EXAMPLE = '... --- ... / -..-. / .... . .-.. .--. / .---- ..--- ...-- ..--..';
const trimAscii = (text: string) => text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');

export function convertMorse(input: string, mode: MorseMode): MorseResult {
  if (input.length > MORSE_MAX_INPUT) throw new MorseError('inputLimit');
  const trimmed = trimAscii(input);
  if (!trimmed) throw new MorseError('empty');
  if (mode === 'encode') {
    // Uppercase only ASCII letters: Unicode uppercasing would silently turn ß
    // into SS or ligatures into several letters, losing the original input.
    let position = 0;
    for (const character of input) {
      position++;
      if (/[ \t\r\n]/.test(character)) continue;
      const letter = /[a-z]/.test(character) ? character.toUpperCase() : character;
      if (!Object.hasOwn(MORSE_ALPHABET, letter)) {
        const point = `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
        throw new MorseError('character', position, point);
      }
    }
    const words = trimmed.split(/[ \t\r\n]+/);
    return {
      output: words.map(word => [...word].map(letter => MORSE_ALPHABET[letter.toUpperCase()]).join(' ')).join(' / '),
      symbols: words.reduce((sum, word) => sum + word.length, 0), words: words.length,
    };
  }
  const tokens = trimmed.split(/[ \t\r\n]+/);
  const words: string[] = [];
  let current = '', symbols = 0;
  tokens.forEach((token, offset) => {
    if (token === '/') {
      if (!current || offset === tokens.length - 1) throw new MorseError('separator', offset + 1);
      words.push(current); current = '';
    } else {
      const letter = FROM_MORSE.get(token);
      if (!letter) throw new MorseError('token', offset + 1);
      current += letter; symbols++;
    }
  });
  words.push(current);
  return { output: words.join(' '), symbols, words: words.length };
}
