import { describe, expect, it } from 'vitest';
import { analyzeHttpRange, HTTP_RANGE_EXAMPLE, HttpRangeError, type HttpRangeErrorCode } from '../http-range';
describe('HTTP byte range resolution', () => {
  it('resolves inclusive, open and suffix ranges in request order', () => {
    const result = analyzeHttpRange(HTTP_RANGE_EXAMPLE, '10000');
    expect(result).toEqual({ size: '10000', status: 206, selectedBytes: '1250', contentRange: null, unsatisfied: [], ranges: [
      { request: '0-499', start: '0', end: '499', length: '500', contentRange: 'bytes 0-499/10000' },
      { request: '9500-', start: '9500', end: '9999', length: '500', contentRange: 'bytes 9500-9999/10000' },
      { request: '-250', start: '9750', end: '9999', length: '250', contentRange: 'bytes 9750-9999/10000' },
    ] });
  });
  it('clips excessive ends and suffixes, preserves duplicates, and drops unsatisfiable items', () => {
    const result = analyzeHttpRange('range:\tBYTES= 000-999 , -999, 9-9, 10-, -0, 0-0, 0-0', ' 0010 ');
    expect(result.ranges.map(row => [row.start, row.end, row.length])).toEqual([
      ['0','9','10'], ['0','9','10'], ['9','9','1'], ['0','0','1'], ['0','0','1'],
    ]);
    expect(result.unsatisfied).toEqual(['10-', '-0']); expect(result.selectedBytes).toBe('23');
  });
  it('returns a candidate 416 and bytes */size when all intervals are unsatisfiable', () => {
    expect(analyzeHttpRange('bytes=10-, -0', '10')).toEqual({size:'10',status:416,ranges:[],unsatisfied:['10-','-0'],selectedBytes:'0',contentRange:'bytes */10'});
    expect(analyzeHttpRange('bytes=0-0, 0-, -1', '0').status).toBe(416);
    expect(analyzeHttpRange('bytes=0-0', '1').contentRange).toBe('bytes 0-0/1');
  });
  it('keeps exact offsets beyond Number precision, including the 30 digit boundary', () => {
    const max = '999999999999999999999999999999';
    const result = analyzeHttpRange('bytes=-1', max);
    expect(result.ranges[0]).toMatchObject({start:'999999999999999999999999999998',end:'999999999999999999999999999998',length:'1'});
    expect(analyzeHttpRange(`bytes=0-${max}`, '9007199254740993').selectedBytes).toBe('9007199254740993');
    expect(analyzeHttpRange('bytes=0-0'.padEnd(2000,' '), '1'.padEnd(100,' ')).status).toBe(206);
    expect(analyzeHttpRange('bytes='+Array(50).fill('0-0').join(','), '1').selectedBytes).toBe('50');
  });
  it('matches independent array slicing for small resources and every interval shape', () => {
    for (let size=0; size<=10; size++) {
      const resource=Array.from({length:size},(_,i)=>i);
      const check = (spec: string, expected: number[]) => {
        const result=analyzeHttpRange('bytes='+spec, String(size));
        expect(result.status).toBe(expected.length ? 206 : 416);
        expect(result.selectedBytes).toBe(String(expected.length));
        if (expected.length) expect(result.ranges[0]).toMatchObject({start:String(expected[0]),end:String(expected.at(-1)),length:String(expected.length)});
      };
      for (let start=0; start<=size+2; start++) {
        check(`${start}-`,resource.slice(start));
        for(let end=start; end<=size+2; end++) check(`${start}-${end}`,resource.slice(start,end+1));
      }
      for(let suffix=0;suffix<=size+2;suffix++) check(`-${suffix}`, suffix ? resource.slice(-suffix) : []);
    }
  });
  it.each<[string,string,HttpRangeErrorCode]>([
    ['', '10','empty'], ['bytes=0-0','', 'size'], ['bytes=0-0','-1','size'], ['bytes=0-0','1.5','size'],
    ['bytes=0-0','1e3','size'], ['bytes=0-0','1'.repeat(31),'size'], ['bytes=0-0','1'.padEnd(101,' '),'size'],
    ['x'.repeat(2001),'10','inputLimit'], ['bytes='+Array(51).fill('0-0').join(','),'10','rangeLimit'],
    ...['items=0-1','bytes=','bytes=-','bytes=,0-1','bytes=0-1,','bytes=0 -1','bytes=+1-2','bytes=١-٢','bytes=0-1\r\nX: a','bytes=0-1\u007f','bytes=0-1\n'].map(value=>[value,'10','syntax'] as [string,string,HttpRangeErrorCode]),
    ['bytes=9-8','0','order'], ['bytes=0-1, 10-9','100','order'], ['bytes=-'+'1'.repeat(31),'10','digits'], ['bytes='+'1'.repeat(31)+'-','10','digits'],
  ])('rejects %j with size %j as %s', (input,size,code) => {
    try { analyzeHttpRange(input,size); throw new Error('Expected rejection'); }
    catch(error) {expect(error).toBeInstanceOf(HttpRangeError);expect((error as HttpRangeError).code).toBe(code);}
  });
  it('reports the range index for reversed or oversized positions', () => {
    expect(()=>analyzeHttpRange('bytes=0-1,10-9','100')).toThrow(expect.objectContaining({code:'order',index:2}));
    expect(()=>analyzeHttpRange('bytes=0-1,-'+'9'.repeat(31),'100')).toThrow(expect.objectContaining({code:'digits',index:2}));
  });
});
