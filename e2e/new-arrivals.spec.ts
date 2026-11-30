import { test, expect } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { readFileSync } from 'node:fs'
const releases: { id: string }[] = JSON.parse(readFileSync(new URL('../src/lib/tool-releases.json', import.meta.url), 'utf8'))

test('new arrivals link to tools in every locale without overlapping home controls', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`${prefix}/`)
    const board = page.getByTestId('new-arrivals')
    await expect(board.getByRole('link')).toHaveCount(3)
    await expect(board).not.toContainText('newArrivals.')
    expect(await board.evaluate(element => getComputedStyle(element).position)).toBe('absolute')
    const boardBox = (await board.boundingBox())!
    const searchBox = (await page.getByTestId('tool-search').boundingBox())!
    const filtersBox = (await page.getByTestId('view-all').boundingBox())!
    expect(boardBox.x).toBeGreaterThanOrEqual(searchBox.x + searchBox.width)
    expect(boardBox.y + boardBox.height).toBeLessThanOrEqual(filtersBox.y)
    for (const release of releases.slice(0, 3)) {
      const path = `${prefix}/tools/${release.id}`
      await expect(board.locator(`a[href="${path}"]`)).toBeVisible()
    }
    await board.getByRole('link').first().click()
    await expect(page).toHaveURL(new RegExp(`${prefix}/tools/${releases[0].id}$`))
    await expect(page.getByTestId('new-arrivals')).toHaveCount(0)
    await expect(page.locator('main h1')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${prefix}/`)
    await expect(board).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    const mobileBoard = (await board.boundingBox())!
    const mobileSearch = (await page.getByTestId('tool-search').boundingBox())!
    expect(mobileBoard.y).toBeGreaterThanOrEqual(mobileSearch.y + mobileSearch.height)
    if (locale === 'zh' || locale === 'ar') {
      await page.screenshot({ path: info.outputPath(`${locale}-mobile.png`) })
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/zh/')
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => document.documentElement.classList.toggle('dark', theme === 'dark'), theme)
    await page.screenshot({ path: info.outputPath(`zh-desktop-${theme}.png`) })
  }
  for (const release of releases.slice(0, 3)) {
    await page.goto('/zh/')
    await page.getByTestId('new-arrivals').locator(`a[href="/zh/tools/${release.id}"]`).click()
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/zh/tools/${release.id}$`))
  }
  expect(errors).toEqual([])
})
