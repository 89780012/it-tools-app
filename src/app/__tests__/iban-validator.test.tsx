import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/iban-validator/page';

const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const input = () => screen.getByLabelText('IBAN');
describe('IBAN validator page', () => {
  it('loads an example, validates, invalidates stale output and clears with focus', () => {
    mount(); click('Load example'); expect(input()).toHaveFocus(); click('Validate');
    expect(screen.getByTestId('iban-valid')).toBeVisible();
    expect(screen.getByTestId('iban-grouped')).toHaveTextContent('GB82 WEST 1234 5698 7654 32');
    fireEvent.change(input(), { target: { value: 'GB83WEST12345698765432' } });
    expect(screen.queryByTestId('tool-output')).not.toBeInTheDocument();
    click('Validate'); expect(input()).toHaveFocus(); expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Checksum does not match');
    expect(screen.getByTestId('iban-expectedDigits')).toHaveTextContent('82');
    expect(screen.queryByTestId('iban-valid')).not.toBeInTheDocument();
    click('Clear'); expect(input()).toHaveValue(''); expect(input()).toHaveFocus();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); expect(screen.queryByTestId('tool-output')).not.toBeInTheDocument();
  });
  it('associates localized validation errors with the input and recovers on edit', () => {
    mount(); click('Validate'); expect(screen.getByRole('alert')).toHaveTextContent('Enter an IBAN.');
    expect(input()).toHaveAttribute('aria-describedby', 'iban-hint iban-error'); expect(input()).toHaveFocus();
    fireEvent.change(input(), { target: { value: 'DE8937040044053201300' } }); click('Validate');
    expect(screen.getByRole('alert')).toHaveTextContent('Expected 22 characters for this country; received 21.');
    fireEvent.change(input(), { target: { value: 'DE89370400440532013000' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); expect(input()).toHaveAttribute('aria-invalid', 'false');
    click('Validate'); expect(screen.getByTestId('iban-valid')).toBeVisible();
  });
});
