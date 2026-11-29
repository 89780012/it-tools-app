import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/i18n/compat'
import { Output } from '../workbench'

afterEach(cleanup)
it('preserves native selection shortcuts and unrelated keys in readonly output', () => {
  render(<LocaleProvider locale="en"><Output value="abcdef" label="Key" /></LocaleProvider>)
  const output = screen.getByRole('textbox', { name: 'Key' }) as HTMLTextAreaElement
  const scroll = vi.fn()
  output.scrollTo = scroll
  output.setSelectionRange(1, 3)
  for (const key of ['Home', 'End']) for (const modifiers of [
    { ctrlKey: true, shiftKey: true }, { ctrlKey: true, altKey: true },
    { ctrlKey: true, metaKey: true }, { ctrlKey: false },
  ]) expect(fireEvent.keyDown(output, { key, ...modifiers })).toBe(true)
  expect(fireEvent.keyDown(output, { key: 'c', ctrlKey: true })).toBe(true)
  expect(scroll).not.toHaveBeenCalled()
  expect([output.selectionStart, output.selectionEnd]).toEqual([1, 3])
  expect(output).toHaveValue('abcdef')
})
