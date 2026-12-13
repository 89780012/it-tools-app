import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { LocaleProvider } from '@/i18n/compat'
import Page from '../[locale]/tools/spf-record-analyzer/page'

it('analyzes the example, surfaces invalid input accessibly, and clears the result', () => {
  render(<MemoryRouter><LocaleProvider locale="en"><Page /></LocaleProvider></MemoryRouter>)
  const input = screen.getByLabelText('SPF record')
  fireEvent.click(screen.getByRole('button', { name: 'Load example' }))
  expect(input).toHaveFocus()
  fireEvent.click(screen.getByRole('button', { name: 'Analyze SPF record' }))
  expect(screen.getByTestId('spf-lookup-summary')).toHaveTextContent('1')
  expect((screen.getByLabelText('Analysis JSON') as HTMLTextAreaElement).value).toContain('"directDnsLookupTerms": 1')

  fireEvent.change(input, { target: { value: 'v=spf1 ip4:bad -all' } })
  fireEvent.click(screen.getByRole('button', { name: 'Analyze SPF record' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Term 2')
  expect(input).toHaveFocus()
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(screen.queryByLabelText('Analysis JSON')).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(input).toHaveValue('')
  expect(input).toHaveFocus()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
