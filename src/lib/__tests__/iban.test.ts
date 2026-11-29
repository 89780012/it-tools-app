import { describe, it, expect } from 'vitest';
import { inspectIban, IBAN_LENGTHS, IbanError } from '../iban';

// Independent reference uses a full decimal BigInt, unlike the streaming implementation.
const remainder = (iban: string) => Number(BigInt((iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55))) % 97n);
const digits = (country: string, bban: string) => String(98 - remainder(country + '00' + bban)).padStart(2, '0');

describe('IBAN basic format, country length and MOD 97', () => {
  it.each([
    'GB82WEST12345698765432', 'DE89370400440532013000', 'FR1420041010050500013M02606',
    'ES9121000418450200051332', 'IT60X0542811101000000123456', 'NL91ABNA0417164300',
    'BE68539007547034', 'CH9300762011623852957', 'NO9386011117947', 'PL61109010140000071219812874',
    'SA0380000000608010167519', 'BR9700360305000010009795493P1', 'LC55HEMM000100010012001200023015',
  ])('matches published example %s', iban => {
    expect(remainder(iban)).toBe(1);
    expect(inspectIban(iban)).toMatchObject({ compact: iban, country: iban.slice(0, 2), valid: true, remainder: 1, checkDigits: iban.slice(2, 4), expectedDigits: iban.slice(2, 4) });
    expect(inspectIban(iban).grouped.replaceAll(' ', '')).toBe(iban);
  });
  it('normalizes only supported whitespace and ASCII case, preserving leading zeros', () => {
    const value = inspectIban(' \tgb82\nwest\r1234\u00a05698 7654 32 ');
    expect(value.compact).toBe('GB82WEST12345698765432');
    expect(value.grouped).toBe('GB82 WEST 1234 5698 7654 32');
    expect(inspectIban('GB82WEST12345698765432'.padEnd(200)).valid).toBe(true);
  });
  it('returns diagnostic results for checksum failure without reporting a valid account', () => {
    expect(inspectIban('GB83WEST12345698765432')).toMatchObject({ valid: false, checkDigits: '83', expectedDigits: '82', remainder: 2 });
    expect(inspectIban('DE88370400440532013000').valid).toBe(false);
  });
  it.each([
    ['', 'empty'], [' \t\n\u00a0', 'empty'], [' '.repeat(201), 'inputLimit'],
    ['GB82-WEST12345698765432', 'syntax'], ['GB８２WEST12345698765432', 'syntax'],
    ['GB82WEſT12345698765432', 'syntax'], ['GB82WE\u200bST12345698765432', 'syntax'],
    ['GB82WEST12345698765432\u202e', 'syntax'], ['GВ82WEST12345698765432', 'syntax'],
    ['GBWEST12345698765432', 'syntax'], ['GB82', 'syntax'], ['US82WEST12345698765432', 'country'],
    ['GB82WEST1234569876543', 'length'], ['GB82WEST123456987654321', 'length'],
  ])('rejects %j with %s', (input, code) => {
    expect(() => inspectIban(input)).toThrow(IbanError);
    try { inspectIban(input); } catch (error) { expect(error).toMatchObject({ code }); }
  });
  it('reports actual and required country length', () => {
    expect(() => inspectIban('DE8937040044053201300')).toThrow(expect.objectContaining({ code: 'length', expected: 22, actual: 21 }));
  });
  it('agrees with the independent reference for all listed lengths and alphanumeric payloads', () => {
    for (const [country, length] of Object.entries(IBAN_LENGTHS)) {
      for (let sample = 0; sample < 20; sample++) {
        const bban = Array.from({ length: length - 4 }, (_, i) => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[(i * 13 + sample * 7) % 36]).join('');
        const check = digits(country, bban), iban = country + check + bban;
        expect(inspectIban(iban)).toMatchObject({ valid: true, remainder: 1, expectedDigits: check });
        const wrong = country + String((Number(check) + 1) % 100).padStart(2, '0') + bban;
        expect(inspectIban(wrong).valid).toBe(false);
        expect(inspectIban(wrong).remainder).toBe(remainder(wrong));
      }
    }
  });
  it('rejects noncanonical 00/01/99 even when modulo alone could pass', () => {
    for (const [canonical, alias] of [['97', '00'], ['98', '01'], ['02', '99']]) {
      let bban = '';
      for (let i = 0; i < 1000; i++) {
        const candidate = String(i).padStart(18, '0');
        if (digits('DE', candidate) === canonical) { bban = candidate; break; }
      }
      expect(bban).not.toBe('');
      const iban = 'DE' + alias + bban;
      expect(remainder(iban)).toBe(1);
      expect(inspectIban(iban)).toMatchObject({ valid: false, expectedDigits: canonical, remainder: 1 });
    }
  });
});
