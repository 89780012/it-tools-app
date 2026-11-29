import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { convertFloat, FloatError, type FloatMode, type FloatWidth } from '../floating-point';
const c = convertFloat;
function rejects(source: string, width: FloatWidth, mode: FloatMode, code: string) {
  expect(() => c(source, width, mode)).toThrow(FloatError);
  try { c(source, width, mode); } catch (e) { expect((e as FloatError).code).toBe(code); }
}
describe('IEEE 754 representation and boundaries', () => {
  it.each([
    ['0.1',32,'3DCCCCCD','0.10000000149011612'], ['0.1',64,'3FB999999999999A','0.1'],
    ['1',32,'3F800000','1'], ['-2.5',64,'C004000000000000','-2.5'],
    ['16777217',32,'4B800000','16777216'], ['9007199254740993',64,'4340000000000000','9007199254740992'],
    ['1.000000059604644775390625',32,'3F800000','1'],
    ['1.000000178813934326171875',32,'3F800002','1.000000238418579'],
    ['1e39',32,'7F800000','Infinity'], ['-1e-999',64,'8000000000000000','-0'],
  ] as const)('encodes %s as binary%i', (input,width,hex,decimal) => {
    expect(c(input,width,'decimal')).toMatchObject({ hex, decimal });
  });
  it.each([32,64] as const)('preserves signed zeros and encodes fixed quiet NaN for %i bits', width => {
    for (const value of ['0','+0','-0']) {
      const r = c(value,width,'decimal');
      expect(r.kind).toBe('zero'); expect(r.decimal).toBe(value === '-0' ? '-0' : '0');
      expect(r.sign).toBe(value === '-0' ? '1' : '0'); expect(r.exponent).toBeNull();
    }
    const nan = c('nAn',width,'decimal');
    expect(nan.kind).toBe('nan'); expect(nan.hex).toBe(width === 32 ? '7FC00000' : '7FF8000000000000');
    for (const value of ['Infinity','+infinity','-INFINITY']) {
      const r = c(value,width,'decimal'); expect(r.kind).toBe('infinity'); expect(r.significand).toBeNull();
      expect(r.decimal).toBe(value[0] === '-' ? '-Infinity' : 'Infinity');
    }
  });
  it.each([
    [32,'00000001','subnormal',-126,'1.401298464324817e-45'],
    [32,'007FFFFF','subnormal',-126,'1.1754942106924411e-38'],
    [32,'00800000','normal',-126,'1.1754943508222875e-38'],
    [32,'7F7FFFFF','normal',127,'3.4028234663852886e+38'],
    [64,'0000000000000001','subnormal',-1022,'5e-324'],
    [64,'000FFFFFFFFFFFFF','subnormal',-1022,'2.225073858507201e-308'],
    [64,'0010000000000000','normal',-1022,'2.2250738585072014e-308'],
    [64,'7FEFFFFFFFFFFFFF','normal',1023,'1.7976931348623157e+308'],
  ] as const)('decodes %i-bit boundary %s', (width,hex,kind,exponent,decimal) => {
    const r=c(hex,width,'hex'); expect(r).toMatchObject({hex,kind,exponent,decimal});
    expect(r.significand?.startsWith(kind === 'normal' ? '1.' : '0.')).toBe(true);
    expect(c(r.decimal,width,'decimal').hex).toBe(hex);
  });
  it.each([[32,'7F800001'],[32,'FFC12345'],[64,'7FF0000000000001'],[64,'FFF8123456789ABC']] as const)('preserves signaling/quiet NaN payload for %i %s', (width,hex) => {
    expect(c(hex,width,'hex')).toMatchObject({hex, kind:'nan', decimal:'NaN', exponent:null,significand:null});
  });
  it('accepts documented outer whitespace, prefixes and decimal grammar', () => {
    expect(c(' \n0x3f800000\t',32,'hex').decimal).toBe('1');
    expect(c('0B00111111100000000000000000000000',32,'binary').hex).toBe('3F800000');
    for (const input of ['.5','5e-1','+0.5','5.E-1',' 0.5 ']) expect(c(input,64,'decimal').decimal).toBe('0.5');
    expect(c(' '.repeat(199)+'0',32,'decimal').decimal).toBe('0');
  });
  it('checks bit decomposition and independent finite reconstruction across both word sizes', () => {
    for (const width of [32,64] as const) fc.assert(fc.property(fc.bigInt({min:0n,max:(1n<<BigInt(width))-1n}), word => {
      const hex=word.toString(16).padStart(width/4,'0').toUpperCase(), r=c(hex,width,'hex');
      expect(c(r.binary,width,'binary')).toEqual(r);
      expect(r.sign+r.exponentBits+r.fractionBits).toBe(r.binary);
      expect(r.binary).toHaveLength(width);
      if (r.kind === 'nan') return;
      expect(c(r.decimal,width,'decimal').hex).toBe(hex);
      if (r.kind !== 'normal' && r.kind !== 'subnormal') return;
      const fraction = Number(BigInt('0b'+r.fractionBits))/2**r.fractionBits.length;
      const reconstructed = (r.sign==='1'?-1:1)*((r.kind==='normal'?1:0)+fraction)*2**r.exponent!;
      expect(reconstructed).toBe(Number(r.decimal));
    }), {numRuns:300});
  });
  it.each(['',' \n\t'])('rejects empty %j', input => rejects(input,32,'decimal','empty'));
  it('enforces the input limit before parsing', () => rejects('0'.repeat(201),64,'hex','limit'));
  it.each(['0x10','1,5','1_000','1e','1e309','-1e999','+NaN','1 2','１２','null','infinite','--1'])('rejects decimal %s', input => rejects(input,32,'decimal','decimal'));
  it.each(['123','000000000','3F80 0000','3F80000G','0x0x3F800000','-3F800000','3f80000000000000'])('rejects malformed 32-bit hex %s', input => rejects(input,32,'hex','hex'));
  it('requires 16 hex digits for 64 bits', () => rejects('3F800000',64,'hex','hex'));
  it.each(['0'.repeat(31),'0'.repeat(33),'0'.repeat(31)+'2','0'.repeat(16)+' '+ '0'.repeat(16)])('rejects malformed binary %s', input => rejects(input,32,'binary','binary'));
});
