import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/isbn-converter/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByLabelText('ISBN book number');
const change = (value: string) => fireEvent.change(input(), { target: { value } });
const output = () => screen.getByLabelText('Validation summary') as HTMLTextAreaElement;
afterEach(() => vi.unstubAllGlobals());
describe('ISBN page', () => {
  it('loads the example, displays conversions and clears stale results and errors', () => {
    mount(); click('Load example'); expect(input()).toHaveFocus(); click('Validate and convert');
    expect(screen.getByTestId('isbn-isbn10')).toHaveTextContent('080442957X');
    expect(screen.getByTestId('isbn-isbn13')).toHaveTextContent('9780804429573');
    change('9791090636071'); expect(screen.queryByLabelText('Validation summary')).not.toBeInTheDocument();
    click('Validate and convert'); expect(screen.getByTestId('isbn-isbn10')).toHaveTextContent('Not available');
    expect(output().value).toContain('ISBN-13: 9791090636071');
    click('Clear'); expect(input()).toHaveValue(''); expect(input()).toHaveFocus();
    expect(screen.queryByLabelText('Validation summary')).not.toBeInTheDocument();
  });
  it('associates errors with the focused input and recovers after a correction', () => {
    mount(); click('Validate and convert'); expect(screen.getByRole('alert')).toHaveTextContent('Enter an ISBN.');
    expect(input()).toHaveAttribute('aria-invalid', 'true'); expect(input()).toHaveFocus();
    expect(input()).toHaveAttribute('aria-describedby', 'isbn-hint isbn-error');
    change('0804429570'); click('Validate and convert'); expect(screen.getByRole('alert')).toHaveTextContent('Expected final character: X.');
    change('080442957x'); expect(screen.queryByRole('alert')).not.toBeInTheDocument(); click('Validate and convert');
    expect(screen.getByTestId('isbn-checkDigit')).toHaveTextContent('X'); expect(input()).toHaveAttribute('aria-invalid', 'false');
  });
  it('copies the localized summary and handles clipboard failure', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount(); change('0306406152'); click('Validate and convert'); click('Copy');
    expect(writeText).toHaveBeenCalledWith(output().value); expect(await screen.findByText('Copied')).toBeVisible();
    writeText.mockRejectedValueOnce(new Error('denied')); click('Copy'); expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change('9780804429573'); click('Validate and convert'); expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
