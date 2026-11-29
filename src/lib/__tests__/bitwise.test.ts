import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { calculateBitwise as calc, BitwiseError, bitWidths, type BitOperation, type BitField } from '../bitwise'

function fails(a: string, b: string, shift: string, width: number, op: BitOperation, code: string, field: BitField = 'a') {
  try { calc(a,b,shift,width,op); expect.fail('Expected an error') }
  catch (error) { expect(error).toBeInstanceOf(BitwiseError); expect(error).toMatchObject({code,field}) }
}
describe('fixed-width bitwise calculator', () => {
  it.each([
    ['and','0xF0','0b10101010','1','160','-96','0xA0'],
    ['or','0xF0','0b10101010','1','250','-6','0xFA'],
    ['xor','0xF0','0b10101010','1','90','90','0x5A'],
    ['not','0','','','255','-1','0xFF'],
    ['shl','129','','1','2','2','0x02'],
    ['shr','129','','1','64','64','0x40'],
    ['sar','129','','1','192','-64','0xC0'],
    ['sar','127','','1','63','63','0x3F'],
  ])('%s matches a known 8-bit vector', (op,a,b,s,unsigned,signed,hex) => {
    const result = calc(a,b,s,8,op as BitOperation)
    expect(result).toMatchObject({unsigned,signed,hex})
    expect(result.binary).toHaveLength(10)
  })
  it.each(bitWidths)('checks signed/unsigned boundaries for %i bits', width => {
    const max = (1n << BigInt(width))-1n, min = -(1n << BigInt(width-1))
    expect(calc(max.toString(),'','',width,'not').unsigned).toBe('0')
    expect(calc(min.toString(),'0','',width,'or').signed).toBe(min.toString())
    expect(calc('-1','0','',width,'or').unsigned).toBe(max.toString())
    fails((max+1n).toString(),'','',width,'not','range')
    fails((min-1n).toString(),'','',width,'not','range')
    expect(calc('0','0','',width,'xor').binary).toBe('0b'+'0'.repeat(width))
    expect(calc('0','','',width,'not').hex).toBe('0x'+'F'.repeat(width/4))
  })
  it('retains all 64 bits beyond JavaScript Number precision', () => {
    expect(calc('18446744073709551615','9007199254740993','',64,'xor')).toMatchObject({unsigned:'18437736874454810622',signed:'-9007199254740994',hex:'0xFFDFFFFFFFFFFFFE'})
    expect(calc('-9223372036854775808','','63',64,'shr').unsigned).toBe('1')
    expect(calc('-9223372036854775808','','63',64,'sar').signed).toBe('-1')
  })
  it.each(bitWidths)('uses counts 0 through %i inclusive without modulo wrapping', width => {
    for (const op of ['shl','shr','sar'] as const) {
      expect(calc('-1','','0',width,op).signed).toBe('-1')
      expect(calc('-1','',String(width),width,op).signed).toBe(op === 'sar' ? '-1' : '0')
      fails('1','',String(width+1),width,op,'shift','shift')
    }
  })
  it.each(['','  '])('requires active operands %j', text => {
    fails(text,'0','',8,'and','empty')
    fails('0',text,'',8,'xor','empty','b')
  })
  it.each(['1.5','1e2','+1','0o77','0x','0b102','-0x1','-0b1','1_000','1 2','１','1|2','NaN','Infinity'])('rejects invalid integer %j', text => {
    fails(text,'0','',8,'and','integer'); fails('0',text,'',8,'or','integer','b')
  })
  it.each(['','-1','1.5','1e0','0x1','+1','9','abc'])('rejects invalid shift %j', text => fails('1','',text,8,'shl','shift','shift'))
  it('limits raw fields before parsing, checks only used fields and trims', () => {
    expect(calc('1'+' '.repeat(199),'','',8,'not').unsigned).toBe('254')
    fails('1'+' '.repeat(200),'','',8,'not','limit')
    fails('1','1'.repeat(201),'',8,'and','limit','b')
    fails('1','','0'.repeat(201),8,'shl','limit','shift')
    expect(calc(' 0XfF ','invalid','invalid',8,'not').unsigned).toBe('0')
    expect(calc(' 0B1 ','invalid',' 01 ',8,'shl').unsigned).toBe('2')
    expect(calc(' -0 ','0001','invalid',8,'or').unsigned).toBe('1')
  })
  it('rejects unsupported settings', () => {
    fails('1','1','1',128,'and','settings')
    fails('1','1','1',8,'invalid' as BitOperation,'settings')
  })
  it('agrees with independent per-bit Boolean operations and shift arrays', () => {
    fc.assert(fc.property(fc.constantFrom(...bitWidths),fc.bigInt({min:0n,max:(1n<<64n)-1n}),fc.bigInt({min:0n,max:(1n<<64n)-1n}),fc.nat(64),(width,sourceA,sourceB,count) => {
      const modulus = 1n << BigInt(width), a=sourceA%modulus,b=sourceB%modulus,s=count%(width+1)
      const bits=(v:bigint)=>v.toString(2).padStart(width,'0').split('')
      const ab=bits(a),bb=bits(b)
      const expected = {
        and:ab.map((v,i)=>v==='1'&&bb[i]==='1'?'1':'0'),
        or:ab.map((v,i)=>v==='1'||bb[i]==='1'?'1':'0'),
        xor:ab.map((v,i)=>v!==bb[i]?'1':'0'), not:ab.map(v=>v==='0'?'1':'0'),
        shl:[...ab.slice(s),...Array(s).fill('0')],
        shr:[...Array(s).fill('0'),...ab.slice(0,width-s)],
        sar:[...Array(s).fill(ab[0]),...ab.slice(0,width-s)],
      }
      for (const op of Object.keys(expected) as BitOperation[]) expect(calc(a.toString(),b.toString(),String(s),width,op).binary).toBe('0b'+expected[op].join(''))
    }),{numRuns:250})
  })
})
