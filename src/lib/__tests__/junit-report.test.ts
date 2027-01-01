import { Blob } from 'node:buffer'
import { describe, expect, it, vi } from 'vitest'
import { inspectJUnitReport, junitExample, junitLimits, readJUnitXml } from '../junit-report'

describe('inspectJUnitReport', () => {
  it('classifies the sample and captures case attributes and diagnostic details', () => {
    const result = inspectJUnitReport(junitExample)
    expect(result).toMatchObject({ ok: true, report: {
      counts: { total: 4, passed: 1, failed: 1, error: 1, skipped: 1 },
      suites: [{ name: 'Checkout', parentIndex: null }, { name: 'Integration', parentIndex: null }],
      cases: [
        { name: 'adds an item', suiteIndex: 0, durationSeconds: 0.012, status: 'passed', diagnostics: [] },
        { name: 'applies a discount', className: 'shop.CartTest', suiteIndex: 0, durationSeconds: 0.031, status: 'failed',
          diagnostics: [{ status: 'failed', type: 'AssertionError', message: 'Expected 19.99, got 24.99',
            text: 'AssertionError: Expected 19.99, got 24.99\n  at shop.CartTest.appliesDiscount(CartTest.java:42)' }] },
        { name: 'connects to inventory', suiteIndex: 1, durationSeconds: 0.08, status: 'error' },
        { name: 'checks reserved stock', suiteIndex: 1, durationSeconds: null, status: 'skipped' },
      ],
    } })
  })

  it('keeps document order across nested suites and uses case records for the totals', () => {
    const result = inspectJUnitReport(`\uFEFF<?xml version="1.0"?>
      <j:testsuite xmlns:j="urn:junit" xmlns:ext="urn:extensions" name="Outer" tests="12" failures="9">
        <j:testcase name="repeat" time="+0.0" />
        <j:testsuites><j:testsuite name="Inner"><j:testcase name="repeat" time="1e-3" /></j:testsuite></j:testsuites>
        <j:system-out><j:testcase name="ignored" /></j:system-out>
        <ext:testsuite><j:testcase name="ignored" /></ext:testsuite>
        <j:error message="Suite-level condition" />
        <j:testcase name="last" time="-5"><ext:failure /></j:testcase>
      </j:testsuite>`)
    expect(result).toEqual({ ok: true, report: {
      counts: { total: 3, passed: 3, failed: 0, error: 0, skipped: 0 },
      suites: [{ name: 'Outer', parentIndex: null }, { name: 'Inner', parentIndex: 0 }],
      cases: [
        { suiteIndex: 0, name: 'repeat', className: null, durationSeconds: 0, status: 'passed', diagnostics: [] },
        { suiteIndex: 1, name: 'repeat', className: null, durationSeconds: 0.001, status: 'passed', diagnostics: [] },
        { suiteIndex: 0, name: 'last', className: null, durationSeconds: null, status: 'passed', diagnostics: [] },
      ],
    } })
  })

  it('counts a case once while preserving all its recognized diagnostics', () => {
    const result = inspectJUnitReport(`<testsuite><testcase name="  " time="1e999">
      <skipped message="Deferred" />
      <failure message="A &amp; B"><![CDATA[  expected <value>  ]]></failure>
      <error type="TimeoutError" />
      <failure message="Second failure" />
    </testcase></testsuite>`)
    expect(result).toMatchObject({ ok: true, report: {
      counts: { total: 1, passed: 0, failed: 0, error: 1, skipped: 0 },
      cases: [{ name: null, durationSeconds: null, status: 'error', diagnostics: [
        { status: 'skipped', message: 'Deferred' },
        { status: 'failed', message: 'A & B', text: 'expected <value>' },
        { status: 'error', type: 'TimeoutError', message: null, text: null },
        { status: 'failed', message: 'Second failure' },
      ] }],
    } })
  })

  it.each([
    [' \n', 'empty'],
    ['<testsuite><testcase></testsuite>', 'xml'],
    ['<!DOCTYPE testsuite SYSTEM "https://example.com/report.dtd"><testsuite/>', 'doctype'],
    ['<report><testsuite /></report>', 'root'],
  ])('rejects invalid XML or an unsupported document root (%s)', (xml, error) => {
    expect(inspectJUnitReport(xml)).toEqual({ ok: false, error })
  })

  it('reports zero recorded cases and enforces both input limits inclusively', () => {
    const xml = '<testsuite tests="10" errors="1"/>'
    expect(inspectJUnitReport(xml.padEnd(junitLimits.characters))).toMatchObject({ ok: true, report: {
      counts: { total: 0, passed: 0, failed: 0, error: 0, skipped: 0 }, cases: [],
    } })
    expect(inspectJUnitReport(xml.padEnd(junitLimits.characters + 1))).toEqual({ ok: false, error: 'tooLong' })
    const withCases = (count: number) => `<testsuite>${'<testcase/>'.repeat(count)}</testsuite>`
    expect(inspectJUnitReport(withCases(junitLimits.cases))).toMatchObject({ ok: true, report: {
      counts: { total: junitLimits.cases, passed: junitLimits.cases },
    } })
    expect(inspectJUnitReport(withCases(junitLimits.cases + 1))).toEqual({ ok: false, error: 'tooMany' })
  })
})

describe('readJUnitXml', () => {
  it('decodes a UTF-8 file with a BOM and rejects invalid UTF-8', async () => {
    await expect(readJUnitXml(new Blob(['\uFEFF<testsuite name="检查"/>']))).resolves.toEqual({
      ok: true, source: '<testsuite name="检查"/>',
    })
    await expect(readJUnitXml(new Blob([Uint8Array.of(0xc3, 0x28)]))).resolves.toEqual({ ok: false, error: 'encoding' })
  })

  it('checks both byte size and decoded length and reports read failures', async () => {
    const oversize = new Blob(['测'.repeat(junitLimits.characters + 2)])
    const read = vi.spyOn(oversize, 'arrayBuffer')
    await expect(readJUnitXml(oversize)).resolves.toEqual({ ok: false, error: 'tooLong' })
    expect(read).not.toHaveBeenCalled()
    await expect(readJUnitXml(new Blob([' '.repeat(junitLimits.characters + 1)]))).resolves.toEqual({ ok: false, error: 'tooLong' })
    const unavailable = new Blob([])
    vi.spyOn(unavailable, 'arrayBuffer').mockRejectedValue(new DOMException('Unavailable', 'NotReadableError'))
    await expect(readJUnitXml(unavailable)).resolves.toEqual({ ok: false, error: 'fileRead' })
  })
})
