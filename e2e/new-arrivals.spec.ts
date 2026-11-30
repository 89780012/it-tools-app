import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { locales } from '../src/i18n/config'

const releases: { id: string }[] = JSON.parse(readFileSync(new URL('../src/lib/tool-releases.json', import.meta.url), 'utf8'))

test('cat peeks and jumps in from the right before showing the noticeboard', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/zh/')

  const pet = page.getByTestId('new-arrivals')
  const cat = pet.locator('button[aria-controls="new-arrivals-board"]')
  await expect(pet).toHaveAttribute('data-phase', 'peeking')
  const scene = pet.locator('.new-arrivals-scene')
  await expect(scene).toHaveCSS('animation-name', 'notice-cat-peek-and-jump')
  await expect(pet.locator('.notice-cat-carried-board')).toHaveCSS('opacity', '0')
  await expect(cat).toHaveAttribute('aria-disabled', 'true')
  await expect(pet.getByRole('link')).toHaveCount(0)
  await expect(pet).toHaveAttribute('data-phase', 'walking')
  await expect(pet.locator('.notice-cat-carried-board')).toBeAttached()
  await expect(pet.getByRole('link')).toHaveCount(0)
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  await expect(page.getByTestId('new-arrivals-confetti').locator('span').first()).toHaveCSS('animation-name', 'notice-confetti')
  await expect(pet).toHaveCSS('position', 'fixed')
  const panel = pet.locator('#new-arrivals-board')
  const panelBox = (await panel.boundingBox())!
  expect(panelBox.x + panelBox.width / 2).toBeCloseTo(720, 0)

  const layoutBefore = await page.getByTestId('view-all').boundingBox()
  const searchBox = (await page.getByTestId('tool-search').boundingBox())!
  expect(layoutBefore!.y - searchBox.y - searchBox.height).toBeLessThan(70)
  const firstLink = pet.getByRole('link').first()
  const toolName = await firstLink.innerText()
  await firstLink.click()
  await expect(page).toHaveURL(new RegExp(`/zh/tools/${releases[0].id}$`))
  await expect(page.locator('main h1')).toHaveText(toolName)
  await expect(pet).toHaveAttribute('data-phase', 'showing')

  await pet.getByRole('button', { name: '知道了' }).press('Enter')
  await expect(pet).toHaveAttribute('data-phase', 'running')
  await expect(pet.getByRole('link')).toHaveCount(0)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(cat).toBeFocused()
  const dock = (await cat.boundingBox())!
  expect(dock.x + dock.width).toBeCloseTo(1432, 0)

  await page.locator('header a[href="/zh/changelog"]').click()
  await expect(page).toHaveURL(/\/zh\/changelog$/)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  expect(await cat.boundingBox()).toEqual(dock)

  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: 'English' }).click()
  await expect(page).toHaveURL(/\/changelog$/)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(cat).toHaveAccessibleName('Show new tools')

  await page.locator('[data-sidebar="header"] a[href="/"]').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  expect((await page.getByTestId('view-all').boundingBox())?.y).toBe(layoutBefore?.y)
  await page.evaluate(() => window.scrollTo({ top: 150, behavior: 'instant' }))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  expect(await cat.boundingBox()).toEqual(dock)
  await cat.click()
  await expect(pet).toHaveAttribute('data-phase', 'opened')
  expect(await cat.boundingBox()).toEqual(dock)
  const openedPanel = (await panel.boundingBox())!
  expect(openedPanel.x + openedPanel.width).toBeCloseTo(dock.x + dock.width, 0)
  expect(openedPanel.y + openedPanel.height).toBeCloseTo(dock.y - 8, 0)
  await expect(pet.getByRole('link')).toHaveCount(3)
  await expect(page.getByTestId('new-arrivals-confetti')).toHaveCount(0)
  await page.mouse.move(0, 0)
  await pet.getByRole('button', { name: 'Got it' }).focus()
  await expect(cat.locator('.notice-cat-eyes')).toHaveCSS('opacity', '1')
  await expect(cat.locator('.notice-cat-sleepy-eyes')).toHaveCSS('opacity', '0')
  await pet.getByRole('button', { name: 'Got it' }).click()
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  expect(await cat.boundingBox()).toEqual(dock)

  await page.reload()
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  expect(errors).toEqual([])
})

test('mobile noticeboard keeps localized links and respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })

  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    await page.goto(`${prefix}/`)
    const pet = page.getByTestId('new-arrivals')
    await expect(pet.getByRole('link')).toHaveCount(3)
    await expect(page.getByTestId('new-arrivals-confetti')).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    for (const release of releases.slice(0, 3)) {
      const link = pet.locator(`a[href="${prefix}/tools/${release.id}"]`)
      await expect(link).toBeVisible()
      await expect(link).not.toContainText('tools.')
    }
  }

  await page.setViewportSize({ width: 680, height: 300 })
  await page.goto('/zh/')
  await page.reload()
  const pet = page.getByTestId('new-arrivals')
  const scene = pet.locator('.new-arrivals-scene')
  await expect(pet).toHaveAttribute('data-phase', 'peeking')
  await expect(scene).toHaveCSS('animation-name', 'notice-cat-peek-reduced')
  const cat = pet.locator('button[aria-controls="new-arrivals-board"]')
  expect((await cat.boundingBox())!.x).toBeGreaterThan(550)
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  await pet.getByRole('button', { name: '知道了' }).click()
  await expect(scene).toHaveCSS('animation-name', 'notice-cat-exit-reduced')
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(pet.getByRole('link')).toHaveCount(0)
})

test('a direct tool visit shows the announcement before the cat rests in the corner', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 })
  await page.goto(`/tools/${releases[0].id}`)
  const pet = page.getByTestId('new-arrivals')
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  await pet.getByRole('button', { name: 'Got it' }).click()
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await pet.getByRole('button', { name: 'Show new tools' }).click()
  await expect(pet).toHaveAttribute('data-phase', 'opened')
  await expect(pet.getByRole('link')).toHaveCount(3)
  const panel = (await pet.locator('#new-arrivals-board').boundingBox())!
  expect(panel.x + panel.width).toBeCloseTo(382, 0)
  expect(panel.y).toBeGreaterThanOrEqual(8)
})
