import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/roman-numeral-converter/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByLabelText(/^(Decimal integer|Roman numeral)$/);
const change = (value: string) => fireEvent.change(input(), { target: { value } });
const mode = (value: string) => fireEvent.change(screen.getByLabelText('Conversion direction'), { target: { value } });
afterEach(() => vi.unstubAllGlobals());
describe('Roman numeral page', () => {
  it('provides both examples, place values, reference, and clears old results when editing', () => {
    mount(); click('Load example'); expect(input()).toHaveValue('1984'); expect(input()).toHaveFocus(); click('Convert');
    expect(screen.getByLabelText('Conversion result')).toHaveValue('MCMLXXXIV');
    expect(screen.getByRole('table')).toHaveAccessibleName('Place-value breakdown');
    expect(screen.getAllByRole('row')).toHaveLength(5);
    expect(screen.getByRole('row', { name: 'Hundreds CM 900' })).toBeVisible();
    mode('decode'); expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
    click('Load example'); expect(input()).toHaveValue('MCMLXXXIV'); click('Convert');
    expect(screen.getByLabelText('Conversion result')).toHaveValue('1984');
    change('X'); expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
    click('Convert'); expect(screen.getByLabelText('Conversion result')).toHaveValue('10');
    click('Clear'); expect(input()).toHaveValue(''); expect(input()).toHaveFocus();
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
  });
  it('links errors to the input, removes stale output and recovers', () => {
    mount(); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Enter a decimal integer');
    expect(input()).toHaveFocus(); expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveAttribute('aria-describedby', 'roman-hint roman-error');
    change('4000'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('1 to 3999');
    mode('decode'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    change('IIII'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Not standard Roman notation');
    change('Ⅳ'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('ASCII');
    change('iv'); click('Convert'); expect(screen.getByLabelText('Conversion result')).toHaveValue('4');
    expect(input()).toHaveAttribute('aria-invalid', 'false');
  });
  it('copies the target value, handles clipboard denial and resets feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount(); change('4'); click('Convert'); click('Copy');
    expect(writeText).toHaveBeenCalledWith('IV'); expect(await screen.findByText('Copied')).toBeVisible();
    writeText.mockRejectedValueOnce(new Error('denied')); click('Copy'); expect(await screen.findByText(/Copy failed/)).toBeVisible();
    mode('decode'); change('IX'); click('Convert'); expect(screen.getByRole('status')).toBeEmptyDOMElement();
    click('Copy'); expect(writeText).toHaveBeenLastCalledWith('9');
    await screen.findByText('Copied');
  });
});
