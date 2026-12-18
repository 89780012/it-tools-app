import { describe, expect, it } from 'vitest'
import { expandUriTemplate, URI_TEMPLATE_LIMITS, UriTemplateError, uriTemplateExample } from '../uri-template-expander'

const vars = JSON.stringify({
  var: 'value', path: '/foo/bar', hello: 'Hello World!', empty: '',
  list: ['red', 'green', 'blue'], keys: { semi: ';', dot: '.', comma: ',' },
})

function problem(template: string, variables = '') {
  try {
    expandUriTemplate(template, variables)
  } catch (error) {
    if (error instanceof UriTemplateError) return error.issue
    throw error
  }
  throw new Error('Expected URI template expansion to fail')
}

describe('expandUriTemplate', () => {
  it.each([
    ['{hello}', 'Hello%20World%21'],
    ['{+path}/here', '/foo/bar/here'],
    ['X{#path,hello}', 'X#/foo/bar,Hello%20World!'],
    ['X{.list*}', 'X.red.green.blue'],
    ['{/list*,path:4}', '/red/green/blue/%2Ffoo'],
    ['{;var,empty,missing}', ';var=value;empty'],
    ['{?list*}', '?list=red&list=green&list=blue'],
    ['?fixed=1{&keys}', '?fixed=1&keys=semi,%3B,dot,.,comma,%2C'],
    ['{?keys*}', '?semi=%3B&dot=.&comma=%2C'],
    ['{keys*}', 'semi=%3B,dot=.,comma=%2C'],
    ['{/list}', '/red,green,blue'],
    ['{var*}', 'value'],
  ])('expands RFC 6570 expression %s', (template, expected) => {
    expect(expandUriTemplate(template, vars).uri).toBe(expected)
  })

  it('expands a relative URI and encodes Unicode in literals and values', () => {
    expect(expandUriTemplate(uriTemplateExample.template, uriTemplateExample.variables).uri)
      .toBe('/repos/demo/web%20tools/issues?state=open&labels=bug&labels=needs%20review&page=2#new')
    expect(expandUriTemplate('/café/🙂/%2f{?text}', '{"text":"K ſ è"}').uri)
      .toBe('/caf%C3%A9/%F0%9F%99%82/%2f?text=%E2%84%AA%20%C5%BF%20%C3%A8')
    expect(expandUriTemplate('{+text}', '{"text":"K ſ !!/"}').uri).toBe('%E2%84%AA%20%C5%BF%20!!/')
  })

  it('uses code point prefixes without splitting raw or percent-encoded characters', () => {
    const source = '{"value":"🙂a%E2%98%83%2f+","raw":"%zz"}'
    expect(expandUriTemplate('{value:1}/{+value:3}/{+value:4}/{+raw:1}', source).uri)
      .toBe('%F0%9F%99%82/%F0%9F%99%82a%E2%98%83/%F0%9F%99%82a%E2%98%83%2f/%25')
    expect(expandUriTemplate('{value:3}', source).uri).toBe('%F0%9F%99%82a%25E2%2598%2583')
    expect(expandUriTemplate('{+emoji:1}/{+surrogate:1}/{+europe:1}', '{"emoji":"%f0%9f%99%82x","surrogate":"%ED%A0%80","europe":"%C3%A9!"}').uri)
      .toBe('%f0%9f%99%82/%ED/%C3%A9')
  })

  it('distinguishes empty strings from missing and empty composite values', () => {
    const source = '{"s":"","list":[],"obj":{"a":null},"some":[null,"",false],"o":{"a&b":"","c":"z"}}'
    expect(expandUriTemplate('{?s,list,obj,missing,missing}{&some*,o*}{;o*}{/o*}', source)).toEqual({
      uri: '?s=&some=&some=false&a%26b=&c=z;a%26b;c=z/a%26b/c=z',
      omitted: ['list', 'obj', 'missing'],
    })
    expect(expandUriTemplate('{?missing}{#missing}', '')).toEqual({ uri: '', omitted: ['missing'] })
  })

  it('preserves lexical numbers and exact, case-sensitive percent-encoded variable names', () => {
    expect(expandUriTemplate('{?n,b,z,Last.Name,last.name,Some%20Name,Some%20name}', `{
      "n":90071992547409931234,"b":true,"z":-0.00e+9,"Last.Name":"A","Some%20Name":"B"
    }`)).toEqual({
      uri: '?n=90071992547409931234&b=true&z=-0.00e%2B9&Last.Name=A&Some%20Name=B',
      omitted: ['last.name', 'Some%20name'],
    })
    expect(expandUriTemplate('{?constructor,__proto__,toString}', '{"__proto__":"text"}'))
      .toEqual({ uri: '?__proto__=text', omitted: ['constructor', 'toString'] })
  })

  it.each([
    ['no space', '', 'template', 'literal'],
    ['/a%xy', '', 'template', 'literal'],
    ['/a}', '', 'template', 'literal'],
    ['/a{', '', 'template', 'expression'],
    ['{{a}}', '', 'template', 'expression'],
    ['{}', '', 'template', 'expression'],
    ['{=future}', '', 'template', 'expression'],
    ['{a,}', '', 'template', 'expression'],
    ['{a..b}', '', 'template', 'expression'],
    ['{a-b}', '', 'template', 'expression'],
    ['{a:0001}', '', 'template', 'expression'],
    ['{a:10000}', '', 'template', 'expression'],
    ['{a*:2}', '', 'template', 'expression'],
    ['{a:2}', '{"a":["1"]}', 'template', 'prefix'],
    ['{a:2}', '{"a":{"x":"1"}}', 'template', 'prefix'],
    ['{a}', '[]', 'variables', 'object'],
    ['{a}', '{"a":', 'variables', 'json'],
    ['{a}', '{"a":1,"a":1}', 'variables', 'duplicate'],
    ['{a}', '{"a":{"x":1,"\\u0078":2}}', 'variables', 'duplicate'],
    ['{a}', '{"a":[["nested"]]}', 'variables', 'value'],
    ['{a}', '{"a":{"k":[]}}', 'variables', 'value'],
    ['{a}', '{"a":"\\uD800"}', 'variables', 'value'],
  ])('rejects invalid input %s %s', (template, source, field, code) => {
    expect(problem(template, source)).toMatchObject({ field, code })
  })

  it('locates invalid template expressions and JSON syntax without returning partial results', () => {
    expect(problem('/x{?ok,bad-}')).toEqual({ field: 'template', code: 'expression', position: 8 })
    expect(problem('/x{?ok}', '{\n "ok": }')).toEqual({ field: 'variables', code: 'json', line: 2, column: 8 })
  })

  it('accepts exact input and output limits and rejects expansion beyond them', () => {
    const template = 'p'.repeat(URI_TEMPLATE_LIMITS.template)
    const source = ' '.repeat(URI_TEMPLATE_LIMITS.variables)
    expect(expandUriTemplate(template, source).uri).toBe(template)
    expect(problem(template + 'p')).toMatchObject({ code: 'templateLimit' })
    expect(problem('x', source + ' ')).toMatchObject({ code: 'variablesLimit' })
    const repeated = '{"x":"' + 'a'.repeat(20_000) + '"}'
    expect(expandUriTemplate('{x}'.repeat(10), repeated).uri).toHaveLength(URI_TEMPLATE_LIMITS.output)
    expect(problem('{x}'.repeat(10) + '!', repeated)).toMatchObject({ code: 'outputLimit' })
    // Use the same variable 11 times to bound amplification from a small template.
    expect(problem('{x}'.repeat(11), repeated)).toMatchObject({ code: 'outputLimit' })
    expect(problem('{a}', '{"a":[' + '['.repeat(40) + '0' + ']'.repeat(40) + ']}'))
      .toMatchObject({ code: 'variablesComplexity' })
  })
})
