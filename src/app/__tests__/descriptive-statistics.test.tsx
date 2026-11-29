import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/descriptive-statistics/page';

const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByLabelText('Numbers');
describe('descriptive statistics page', () => {
  it('calculates the example, discards stale results on edit and clears with focus', () => {
    mount(); click('Load example'); expect(input()).toHaveFocus(); click('Calculate');
    expect(screen.getByTestId('statistics-mean')).toHaveTextContent('5');
    expect(screen.getByTestId('statistics-populationVariance')).toHaveTextContent('4');
    expect((screen.getByTestId('tool-output') as HTMLTextAreaElement).value).toContain('Population standard deviation: 2');
    fireEvent.change(input(), { target: { value: '2 invalid' } });
    expect(screen.queryByTestId('tool-output')).not.toBeInTheDocument();
    click('Calculate'); expect(input()).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Value 2 is not a decimal number.');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveAttribute('aria-describedby', 'statistics-hint statistics-error');
    click('Clear'); expect(input()).toHaveValue(''); expect(input()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('statistics-mean')).not.toBeInTheDocument();
  });
  it('recovers from an empty input and explains undefined sample statistics', () => {
    mount(); click('Calculate'); expect(screen.getByRole('alert')).toHaveTextContent('Enter at least one number.');
    fireEvent.change(input(), { target: { value: '5' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); click('Calculate');
    expect(screen.getByTestId('statistics-sampleVariance')).toHaveTextContent('Unavailable (needs at least 2 values)');
    expect(screen.getByTestId('statistics-populationVariance')).toHaveTextContent('0');
    expect(input()).toHaveAttribute('aria-invalid', 'false');
  });
});
