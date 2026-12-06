import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import Home from '../[locale]/page'
import { LocaleProvider } from '@/i18n/compat'
import { FAVORITES_KEY, RECENT_KEY } from '@/lib/tool-preferences'

beforeEach(() => { vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false })); localStorage.clear(); window.history.replaceState({}, '', '/') })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const mount = () =>
  render(
    <BrowserRouter>
      <LocaleProvider locale="en">
        <Home />
      </LocaleProvider>
    </BrowserRouter>,
  )

describe('home workflows', () => {
  it('opens the full catalog and ranks common tool searches', () => {
    mount()
    expect(screen.getByRole('heading', { name: 'All tools' })).toBeInTheDocument()
    expect(screen.getAllByTestId(/^tool-card-/)).toHaveLength(36)
    fireEvent.change(screen.getByTestId('tool-search'), { target: { value: 'JSON' } })
    expect(screen.getAllByTestId(/^tool-card-/)[0]).toHaveAttribute('data-testid', 'tool-card-json-formatter')
    fireEvent.change(screen.getByTestId('tool-search'), { target: { value: 'JSON Patch' } })
    expect(screen.getAllByTestId(/^tool-card-/)[0]).toHaveAttribute('data-testid', 'tool-card-json-patch')
  })
  it('shows saved favorites in their stored order', () => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(['text-diff', 'json-formatter']))
    mount()
    fireEvent.click(screen.getByTestId('view-favorites'))
    expect(screen.getAllByTestId(/^tool-card-/).map(card => card.dataset.testid))
      .toEqual(['tool-card-text-diff', 'tool-card-json-formatter'])
  })
  it('favorites a tool independently of navigation, filters it and persists after remount', () => {
    const first = mount()
    fireEvent.change(screen.getByTestId('tool-search'), { target: { value: 'json-formatter' } })
    fireEvent.click(screen.getByTestId('favorite-json-formatter'))
    expect(screen.getByTestId('favorite-json-formatter')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(JSON.parse(localStorage.getItem(FAVORITES_KEY)!)).toEqual([
      'json-formatter',
    ])
    expect(
      screen.getByTestId('favorite-json-formatter').closest('a'),
    ).toBeNull()
    fireEvent.change(screen.getByTestId('tool-search'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('view-favorites'))
    expect(screen.getAllByTestId(/^tool-card-/)).toHaveLength(1)
    first.unmount()
    mount()
    fireEvent.click(screen.getByTestId('view-favorites'))
    expect(screen.getByTestId('tool-card-json-formatter')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('favorite-json-formatter'))
    expect(screen.getByText(/Save frequently used tools/)).toBeInTheDocument()
  })
  it('paginates the full catalog, restores the page and resets on filtering', () => {
    window.history.replaceState({}, '', '/?view=all')
    const first = mount()
    expect(screen.getAllByTestId(/^tool-card-/)).toHaveLength(36)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(window.location.search).toContain('page=2')
    const ids = screen.getAllByTestId(/^tool-card-/).map(card => card.dataset.testid)
    first.unmount()
    mount()
    expect(screen.getAllByTestId(/^tool-card-/).map(card => card.dataset.testid)).toEqual(ids)
    fireEvent.change(screen.getByTestId('tool-search'), { target: { value: 'docker-cheatsheet' } })
    expect(screen.getAllByTestId(/^tool-card-/)).toHaveLength(1)
    expect(window.location.search).not.toContain('page=')
  })
  it('accepts category links and clamps invalid page parameters', () => {
    window.history.replaceState({}, '', '/?category=network&page=999999')
    mount()
    expect(screen.getByTestId('category-network')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByTestId(/^tool-card-/).length).toBeGreaterThan(0)
    expect(screen.queryByTestId('tool-card-json-formatter')).toBeNull()
  })
  it('searches by tool ID and intersects category selection', () => {
    mount()
    fireEvent.change(screen.getByTestId('tool-search'), {
      target: { value: 'json-to-types' },
    })
    expect(screen.getAllByTestId(/^tool-card-/)).toHaveLength(1)
    fireEvent.click(screen.getByTestId('category-network'))
    expect(screen.queryByTestId('tool-card-json-to-types')).toBeNull()
    expect(screen.getByText('No matching tools found')).toBeInTheDocument()
  })
  it('shows ordered recent tools and clears their stored history', () => {
    localStorage.setItem(
      RECENT_KEY,
      JSON.stringify(['text-diff', 'json-formatter']),
    )
    mount()
    fireEvent.click(screen.getByTestId('view-recent'))
    expect(
      screen.getAllByTestId(/^tool-card-/).map((card) => card.dataset.testid),
    ).toEqual(['tool-card-text-diff', 'tool-card-json-formatter'])
    fireEvent.click(
      screen.getByRole('button', { name: 'Clear recent history' }),
    )
    expect(
      screen.getByText('Tools you open will appear here.'),
    ).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)).toEqual([])
  })
})
