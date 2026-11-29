import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/morse-code-translator/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByLabelText(/^(Text to encode|Morse code to decode)$/);
const change = (value: string) => fireEvent.change(input(), { target: { value } });
const output = () => screen.getByLabelText('Conversion result') as HTMLTextAreaElement;
const mode = (value: string) => fireEvent.change(screen.getByLabelText('Conversion direction'), { target: { value } });
afterEach(() => vi.unstubAllGlobals());
describe('Morse translator page', () => {
  it('provides both examples, clears stale output on edits and mode changes, and resets focus', () => {
    mount(); click('Load example'); expect(input()).toHaveFocus(); click('Convert');
    expect(output().value).toContain('... --- ... / -..-. /');
    expect(screen.getByTestId('morse-counts')).toHaveTextContent('Characters: 12 · Words: 4');
    mode('decode'); expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
    click('Load example'); click('Convert'); expect(output().value).toBe('SOS / HELP 123?');
    change('...'); expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
    click('Convert'); expect(output().value).toBe('S');
    click('Clear'); expect(input()).toHaveFocus(); expect(input()).toHaveValue('');
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument();
  });
  it('associates localized errors with the input and recovers', () => {
    mount(); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Enter text or Morse code.');
    expect(input()).toHaveFocus(); expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveAttribute('aria-describedby', 'morse-hint morse-error');
    change('A😀'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('position 2: U+1F600');
    mode('decode'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    change('/ ...'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('token 1');
    change('......'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Unknown Morse group');
    change('... --- ...'); click('Convert'); expect(output().value).toBe('SOS');
    expect(input()).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('copies only the converted text, reports clipboard failure and resets feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount(); change('sos'); click('Convert'); click('Copy');
    expect(writeText).toHaveBeenCalledWith('... --- ...'); expect(await screen.findByText('Copied')).toBeVisible();
    writeText.mockRejectedValueOnce(new Error('denied')); click('Copy'); expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change('hi'); click('Convert'); expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
