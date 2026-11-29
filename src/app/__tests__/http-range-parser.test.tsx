import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/compat';
import Page from '../[locale]/tools/http-range-parser/page';
const mount = () => render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>);
const click = (name: string) => fireEvent.click(screen.getByRole('button', {name}));
const input = () => screen.getByLabelText('Range request header');
const size = () => screen.getByLabelText('Representation size in bytes');
const change = (element: HTMLElement, value: string) => fireEvent.change(element,{target:{value}});
afterEach(()=>vi.unstubAllGlobals());
it('shows resolved ranges and clears stale output after either input changes',()=>{
 mount();click('Load example');expect(input()).toHaveFocus();click('Analyze ranges');
 expect(screen.getAllByTestId('range-row')).toHaveLength(3);expect(screen.getByTestId('range-total')).toHaveTextContent('1250');
 change(size(),'10');expect(screen.queryByLabelText('Analysis JSON')).not.toBeInTheDocument();click('Analyze ranges');
 expect(screen.getByTestId('range-total')).toHaveTextContent('20');
 change(input(),'bytes=10-');expect(screen.queryByLabelText('Analysis JSON')).not.toBeInTheDocument();click('Analyze ranges');
 expect(screen.getByTestId('range-status')).toHaveTextContent('416');expect(screen.getByTestId('range-content')).toHaveTextContent('bytes */10');
 click('Clear');expect(input()).toHaveValue('');expect(size()).toHaveValue('');expect(input()).toHaveFocus();
});
it('focuses the invalid field, links error text and recovers',()=>{
 mount();click('Analyze ranges');expect(size()).toHaveFocus();expect(size()).toHaveAttribute('aria-invalid','true');
 expect(size()).toHaveAttribute('aria-describedby','range-size-hint range-error');
 change(size(),'100');change(input(),'bytes=9-8');click('Analyze ranges');
 expect(input()).toHaveFocus();expect(screen.getByRole('alert')).toHaveTextContent('Range 1:');
 expect(input()).toHaveAttribute('aria-describedby','range-hint range-error');
 change(input(),'bytes=0-0');expect(screen.queryByRole('alert')).not.toBeInTheDocument();click('Analyze ranges');
 expect(screen.getByTestId('range-total')).toHaveTextContent(/^1$/);
});
it('handles clipboard denial and resets feedback with new results',async()=>{
 const writeText=vi.fn().mockRejectedValue(new Error('denied'));vi.stubGlobal('navigator',{clipboard:{writeText}});
 mount();click('Load example');click('Analyze ranges');click('Copy');expect(await screen.findByText(/Copy failed/)).toBeVisible();
 writeText.mockResolvedValue(undefined);click('Copy');expect(await screen.findByText('Copied')).toBeVisible();
 expect(writeText).toHaveBeenLastCalledWith((screen.getByLabelText('Analysis JSON') as HTMLTextAreaElement).value);
 change(size(),'1');click('Analyze ranges');expect(screen.getByRole('status')).toBeEmptyDOMElement();
});
