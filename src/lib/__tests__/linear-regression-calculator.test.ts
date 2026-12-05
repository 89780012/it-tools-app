import { describe, expect, it } from 'vitest'
import { calculateLinearRegression } from '../linear-regression-calculator'

function fit(input: string) {
  const result = calculateLinearRegression(input)
  if (!result.ok) throw new Error(result.error)
  return result.report
}

describe('calculateLinearRegression', () => {
  it('fits ordinary least squares with an intercept and signed residuals', () => {
    const report = fit('1, 2\n2, 4\n3, 3\n4, 6\n5, 5')
    expect(report).toMatchObject({ pointCount: 5, slope: 0.8, rSquared: 0.64 })
    expect(report.intercept).toBeCloseTo(1.6, 12)
    const fitted = [2.4, 3.2, 4, 4.8, 5.6]
    const residuals = [-0.4, 0.8, -1, 1.2, -0.6]
    report.observations.forEach((row, index) => {
      expect(row.fittedY).toBeCloseTo(fitted[index], 12)
      expect(row.residual).toBeCloseTo(residuals[index], 12)
    })
  })

  it('keeps order, original row numbers and duplicate X values across delimiters and line endings', () => {
    const report = fit('٠، ١\r\n\r\n１； −１\r1\t-1\n2e0   -3')
    expect(report).toEqual({
      pointCount: 4, slope: -2, intercept: 1, rSquared: 1,
      observations: [
        { line: 1, x: 0, y: 1, fittedY: 1, residual: 0 },
        { line: 3, x: 1, y: -1, fittedY: -1, residual: 0 },
        { line: 4, x: 1, y: -1, fittedY: -1, residual: 0 },
        { line: 5, x: 2, y: -3, fittedY: -3, residual: 0 },
      ],
    })
  })

  it('gives a horizontal fit with no R² when Y is constant and zero R² for zero correlation', () => {
    expect(fit('0 5\n1 5')).toMatchObject({
      slope: 0, intercept: 5, rSquared: null,
      observations: [{ fittedY: 5, residual: 0 }, { fittedY: 5, residual: 0 }],
    })
    expect(fit('-1 2\n0 1\n1 2')).toMatchObject({ slope: 0, rSquared: 0 })
  })

  it('retains small variations near large common offsets', () => {
    const report = fit('999999999998 999999999996\n999999999999 999999999998\n1000000000000 1000000000000')
    expect(report).toMatchObject({ slope: 2, intercept: -1e12, rSquared: 1 })
    expect(report.observations.map(row => row.residual)).toEqual([0, 0, 0])
  })

  it('keeps the intercept contribution from small Y values in mixed scales', () => {
    const report = fit('0 1e12\n1 1e-5\n0 -1e12\n-1 1e-5')
    expect(report).toMatchObject({ slope: 0, intercept: 5e-6, rSquared: 0 })
  })

  it.each([
    ['', 'tooFew'],
    ['\n 1 2 \r\n', 'tooFew'],
    ['1 2\n1.0 4', 'constantX'],
  ])('reports %s as %s', (input, error) => {
    expect(calculateLinearRegression(input)).toEqual({ ok: false, error })
  })

  it.each([
    ['1,,2', 'pair'],
    ['1;', 'pair'],
    ['1 2 3', 'pair'],
    ['X Y', 'number'],
    ['1 0x10', 'number'],
    ['NaN 1', 'number'],
    ['1 1e309', 'magnitude'],
    ['1e-999 0', 'magnitude'],
    ['0 -1.0000001e12', 'magnitude'],
  ])('reports the original line containing %s', (row, error) => {
    expect(calculateLinearRegression(`0 1\n\n${row}`)).toEqual({ ok: false, error, line: 3 })
  })

  it('enforces inclusive coordinate and input limits', () => {
    const report = fit('-1e12 0\n-1e-12 0e-999')
    expect(report.observations.map(row => row.x)).toEqual([-1e12, -1e-12])
    const lines = Array.from({ length: 2000 }, (_, index) => `${index}, ${index}`).join('\n')
    expect(fit(lines.padEnd(100_000)).pointCount).toBe(2000)
    expect(calculateLinearRegression(lines + '\n')).toEqual({ ok: false, error: 'lines' })
    expect(calculateLinearRegression(lines.padEnd(100_001))).toEqual({ ok: false, error: 'length' })
  })
})
