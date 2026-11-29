import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/geohash-converter/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => vi.unstubAllGlobals());
describe('Geohash workbench', () => {
  it('loads examples in both directions, reports cell values and clears all inputs', () => {
    mount(); click('Load example'); expect(screen.getByLabelText('Latitude (°)')).toHaveFocus(); click('Convert');
    expect(screen.getAllByTestId('tool-output')[0]).toHaveValue('ezs42');
    expect(screen.getByTestId('cell-latitude')).toHaveTextContent('42.60498046875');
    change('Operation', 'decode'); expect(screen.queryByTestId('tool-output')).not.toBeInTheDocument();
    click('Load example'); expect(screen.getByLabelText('Geohash')).toHaveFocus(); click('Convert');
    expect(screen.getAllByTestId('tool-output')[0]).toHaveValue('ezs42');
    click('Clear'); expect(screen.getByLabelText('Geohash')).toHaveValue(''); expect(screen.getByLabelText('Geohash')).toHaveFocus();
    change('Operation', 'encode');
    for (const label of ['Latitude (°)', 'Longitude (°)', 'Hash length (1–12)']) expect(screen.getByLabelText(label)).toHaveValue('');
  });
  it('associates validation errors with the relevant field, focuses it and recovers', () => {
    mount(); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Enter a decimal latitude');
    expect(screen.getByLabelText('Latitude (°)')).toHaveAttribute('aria-describedby', 'geohash-hint geohash-error');
    click('Load example'); click('Convert');
    change('Longitude (°)', '181'); expect(screen.queryByTestId('tool-output')).not.toBeInTheDocument(); click('Convert');
    expect(screen.getByLabelText('Longitude (°)')).toHaveFocus(); expect(screen.getByLabelText('Longitude (°)')).toHaveAttribute('aria-invalid', 'true');
    change('Longitude (°)', '-5.6'); expect(screen.queryByRole('alert')).not.toBeInTheDocument(); click('Convert');
    expect(screen.getAllByTestId('tool-output')[0]).toHaveValue('ezs42');
    change('Operation', 'decode'); change('Geohash', 'a'); click('Convert');
    expect(screen.getByLabelText('Geohash')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('1–12 Geohash');
  });
  it('reports clipboard denial and resets notices when results change', async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount(); click('Load example'); click('Convert'); click('Copy');
    expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change('Hash length (1–12)', '4'); click('Convert'); expect(screen.getAllByRole('status')[0]).toBeEmptyDOMElement();
    click('Copy'); expect(await screen.findByText('Copied')).toBeVisible(); expect(writeText).toHaveBeenLastCalledWith('ezs4');
  });
});
