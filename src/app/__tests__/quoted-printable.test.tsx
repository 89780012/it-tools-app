import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/i18n/compat'
import Page from '../[locale]/tools/quoted-printable/page'
const mount = () =>
  render(
    <MemoryRouter>
      <LocaleProvider locale="en">
        <Page />
      </LocaleProvider>
    </MemoryRouter>,
  )
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const output = () => screen.getByLabelText('Conversion result')
afterEach(() => vi.unstubAllGlobals())
describe('Quoted-Printable page', () => {
  it('converts both examples, invalidates results when options change and clears with focus', () => {
    mount()
    click('Load example')
    click('Convert')
    expect(output()).toHaveValue(
      'Hello=20=E4=B8=96=E7=95=8C!\nPrice=20=3D=2042=20=E2=82=AC',
    )
    change('Operation', 'decode')
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument()
    click('Load example')
    click('Convert')
    expect(output()).toHaveValue('Hello 世界!\n')
    change('Byte representation', 'hex')
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument()
    click('Convert')
    expect(output()).toHaveValue('48656c6c6f20e4b896e7958c210a')
    expect(screen.getByTestId('qp-bytes')).toHaveTextContent('Byte count: 14')
    change('Operation', 'encode')
    click('Load example')
    click('Convert')
    expect(output()).toHaveValue('Hello=20=E4=B8=96=E7=95=8C!=0A')
    click('Clear')
    expect(screen.getByLabelText('Input data')).toHaveValue('')
    expect(screen.getByLabelText('Input data')).toHaveFocus()
    expect(screen.getByLabelText('Operation')).toHaveValue('encode')
    expect(screen.getByLabelText('Byte representation')).toHaveValue('text')
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument()
  })
  it('links errors to the input, removes stale output and recovers from non-UTF-8 in hex mode', () => {
    mount()
    click('Convert')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter data to convert.',
    )
    expect(screen.getByLabelText('Input data')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(screen.getByLabelText('Input data')).toHaveAttribute(
      'aria-describedby',
      'qp-hint qp-error',
    )
    expect(screen.getByLabelText('Input data')).toHaveFocus()
    change('Operation', 'decode')
    change('Input data', '=FF')
    click('Convert')
    expect(screen.getByRole('alert')).toHaveTextContent('not valid UTF-8')
    change('Byte representation', 'hex')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    click('Convert')
    expect(output()).toHaveValue('ff')
    change('Input data', 'ok\n=G0')
    expect(screen.queryByLabelText('Conversion result')).not.toBeInTheDocument()
    click('Convert')
    expect(screen.getByRole('alert')).toHaveTextContent('line 2')
    change('Input data', '=41')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    click('Convert')
    expect(output()).toHaveValue('41')
  })
  it('copies exact CRLF output, handles clipboard failure and resets copy feedback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    mount()
    change('Input data', 'a\nb')
    click('Convert')
    click('Copy')
    expect(writeText).toHaveBeenCalledWith('a\r\nb')
    expect(await screen.findByRole('status')).toHaveTextContent('Copied')
    writeText.mockRejectedValueOnce(new Error('denied'))
    click('Copy')
    expect(await screen.findByText(/Copy failed/)).toBeVisible()
    expect(output()).toHaveValue('a\nb')
    click('Load example')
    click('Convert')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
  it('supports copying and downloading a valid zero-byte decoded body', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    mount()
    change('Operation', 'decode')
    change('Input data', '=\n')
    click('Convert')
    expect(output()).toHaveValue('')
    expect(screen.getByTestId('qp-bytes')).toHaveTextContent('Byte count: 0')
    expect(screen.getByRole('button', { name: 'Download' })).toBeEnabled()
    click('Copy')
    expect(writeText).toHaveBeenCalledWith('')
    expect(await screen.findByRole('status')).toHaveTextContent('Copied')
  })
})
