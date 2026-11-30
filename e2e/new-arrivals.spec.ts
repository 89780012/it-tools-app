import { test, expect } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { readFileSync } from 'node:fs'
const releases: { id: string }[] = JSON.parse(readFileSync(new URL('../src/lib/tool-releases.json', import.meta.url), 'utf8'))

test('pet noticeboard floats outside layout, collapses and links to localized tools', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`${prefix}/`)
    const board = page.getByTestId('new-arrivals')
    await expect(board.getByRole('link')).toHaveCount(3)
    await expect(board).not.toContainText('newArrivals.')
    expect(await board.evaluate(element => getComputedStyle(element).position)).toBe('fixed')
    const boardBox = (await board.boundingBox())!
    expect(boardBox.x + boardBox.width).toBeLessThanOrEqual(1440)
    const layoutBefore = await page.getByTestId('view-all').boundingBox()
    const searchBox = (await page.getByTestId('tool-search').boundingBox())!
    expect(layoutBefore!.y - searchBox.y - searchBox.height).toBeLessThan(70)
    await board.getByRole('button').click()
    await expect(board.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    await expect(board.getByRole('link')).toHaveCount(0)
    expect(await page.getByTestId('view-all').boundingBox()).toEqual(layoutBefore)
    await board.getByRole('button').click()
    expect(await page.getByTestId('view-all').boundingBox()).toEqual(layoutBefore)
    await page.evaluate(() => window.scrollTo({ top: 150, behavior: 'instant' }))
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    expect((await board.boundingBox())!.y).toBe(boardBox.y)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    for (const release of releases.slice(0, 3)) {
      const path = `${prefix}/tools/${release.id}`
      await expect(board.locator(`a[href="${path}"]`)).toBeVisible()
    }
    const firstName = await board.getByRole('link').first().locator('[title]').textContent()
    await board.getByRole('link').first().click()
    await expect(page).toHaveURL(new RegExp(`${prefix}/tools/${releases[0].id}$`))
    await expect(page.getByTestId('new-arrivals')).toHaveCount(0)
    await expect(page.locator('main h1')).toHaveText(firstName!)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${prefix}/`)
    await expect(board).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await expect(board.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    const mobileLayout = await page.getByTestId('view-all').boundingBox()
    if (locale === 'zh') await page.screenshot({ path: info.outputPath('zh-mobile-collapsed.png') })
    await board.getByRole('button').click()
    await expect(board.getByRole('link')).toHaveCount(3)
    expect(await page.getByTestId('view-all').boundingBox()).toEqual(mobileLayout)
    expect((await board.boundingBox())!.x).toBeGreaterThanOrEqual(0)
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
    const link = page.getByTestId('new-arrivals').locator(`a[href="/zh/tools/${release.id}"]`)
    const name = await link.locator('[title]').textContent()
    await link.click()
    await expect(page.locator('main h1')).toHaveText(name!)
    await expect(page).toHaveURL(new RegExp(`/zh/tools/${release.id}$`))
  }
  expect(errors).toEqual([])
})
