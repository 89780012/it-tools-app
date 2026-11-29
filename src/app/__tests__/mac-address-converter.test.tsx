import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/mac-address-converter/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
afterEach(() => vi.unstubAllGlobals());
describe('MAC address page', () => {
  it('provides example, output formats, flags, case selection and clear', () => {
    const { container } = mount();
    expect([...container.querySelectorAll('#mac-hint bdi')].map(node => [node.getAttribute('dir'), node.textContent])).toEqual([
      ['ltr', '00:1A:2B:3C:4D:5E'], ['ltr', '00-1A-2B-3C-4D-5E'], ['ltr', '001A.2B3C.4D5E'], ['ltr', '001A2B3C4D5E'],
    ]);
    click('Load example'); expect(screen.getByLabelText('MAC address')).toHaveFocus(); click('Convert');
    expect(screen.getByLabelText('Formatted address')).toHaveValue('00:1a:2b:3c:4d:5e');
    expect(screen.getByText('Unicast (individual)')).toBeVisible(); expect(screen.getByText('Globally administered (U/L = 0)')).toBeVisible();
    change('Output format', 'eui64'); expect(screen.getByLabelText('Formatted address')).toHaveValue('021a:2bff:fe3c:4d5e');
    change('Letter case', 'upper'); expect(screen.getByLabelText('Formatted address')).toHaveValue('021A:2BFF:FE3C:4D5E');
    change('MAC address', 'ff:ff:ff:ff:ff:ff'); expect(screen.queryByLabelText('Formatted address')).not.toBeInTheDocument();
    click('Convert'); expect(screen.getByText('Broadcast address')).toBeVisible(); expect(screen.getByText('Multicast (group)')).toBeVisible();
    click('Clear'); expect(screen.getByLabelText('MAC address')).toHaveValue(''); expect(screen.getByLabelText('MAC address')).toHaveFocus();
    expect(screen.queryByLabelText('Formatted address')).not.toBeInTheDocument();
  });
  it('links errors to input, removes stale errors and recovers', () => {
    mount(); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Enter a MAC address.');
    expect(screen.getByLabelText('MAC address')).toHaveAttribute('aria-describedby', 'mac-hint mac-error');
    change('MAC address', '00:1a-2b:3c:4d:5e'); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('Do not mix');
    change('MAC address', '0'.repeat(101)); click('Convert'); expect(screen.getByRole('alert')).toHaveTextContent('100 UTF-16');
    click('Load example'); expect(screen.queryByRole('alert')).not.toBeInTheDocument(); click('Convert');
    expect(screen.getByLabelText('MAC address')).toHaveAttribute('aria-invalid', 'false');
  });
  it('copies current format, reports denial and resets copy feedback on output changes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined); vi.stubGlobal('navigator', { clipboard: { writeText } });
    mount(); click('Load example'); click('Convert'); click('Copy');
    expect(writeText).toHaveBeenCalledWith('00:1a:2b:3c:4d:5e'); expect(await screen.findByText('Copied')).toBeVisible();
    change('Output format', 'plain'); expect(screen.getByRole('status')).toBeEmptyDOMElement();
    writeText.mockRejectedValueOnce(new Error('denied')); click('Copy'); expect(await screen.findByText(/Copy failed/)).toBeVisible();
    change('Letter case', 'upper'); expect(screen.getByRole('status')).toBeEmptyDOMElement();
    click('Copy'); expect(writeText).toHaveBeenLastCalledWith('001A2B3C4D5E'); await screen.findByText('Copied');
  });
});
