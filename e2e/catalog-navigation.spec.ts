import { test, expect } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { visibleTools, visibleToolsConfig } from '../src/lib/tools-config'

test('catalog pages, category navigation and global search remain reachable', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('main')).toHaveCount(1)
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(0)
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(Math.min(36, visibleTools.length))
  if (visibleTools.length > 36) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page).toHaveURL(/page=2/)
    await expect(page.getByTestId(`tool-card-${visibleTools[36].id}`)).toBeVisible()
    await page.reload()
    await expect(page.getByTestId(`tool-card-${visibleTools[36].id}`)).toBeVisible()
    // The 145th visible tool creates a fifth page; verify the partially filled last page too.
    const lastPage = Math.ceil(visibleTools.length / 36)
    for (let current = 2; current < lastPage; current++) await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`page=${lastPage}`))
    await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(visibleTools.length - (lastPage - 1) * 36)
    await expect(page.getByTestId(`tool-card-${visibleTools.at(-1)!.id}`)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
    await page.reload()
    await expect(page.getByTestId(`tool-card-${visibleTools.at(-1)!.id}`)).toBeVisible()
  }
  const category = visibleToolsConfig.find(group => group.tools.length > 8)!
  await sidebar.getByTestId(`sidebar-category-${category.id}`).click()
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  await sidebar.getByTestId(`sidebar-browse-${category.id}`).click()
  await expect(page).toHaveURL(new RegExp(`category=${category.id}`))
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(Math.min(36, category.tools.length))
  const lastInCategory = category.tools.at(-1)!
  await page.getByTestId('tool-search').fill(lastInCategory.id)
  await page.getByTestId(`tool-card-${lastInCategory.id}`).getByRole('link').click()
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', lastInCategory.path)
  await expect(sidebar.locator('a[href*="/tools/"]')).toHaveCount(8)
  const lastTool = visibleTools.at(-1)!
  await page.goto('/')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(lastTool.id)
  await dialog.locator(`a[href="${lastTool.path}"]`).click()
  await expect(page).toHaveURL(new RegExp(`${lastTool.path}$`))
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', lastTool.path)
  expect(errors).toEqual([])
})

test('search beyond first page, mobile navigation, RTL and themes', async ({ page }, info) => {
  for (const locale of locales) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(locale === 'en' ? '/' : `/${locale}`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.getByTestId('tool-search')).toBeVisible()
    const firstCard = page.getByTestId(`tool-card-${visibleTools[0].id}`)
    await expect.poll(() => firstCard.evaluate(card => innerHeight - card.getBoundingClientRect().top))
      .toBeGreaterThan(70)
    const initialScripts = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(resource => new URL(resource.name).pathname)
      .filter(pathname => pathname.startsWith('/assets/') && pathname.endsWith('.js')))
    if (initialScripts.some(pathname => pathname.startsWith('/assets/index-'))) {
      const localeScripts = initialScripts.filter(pathname => pathname.startsWith('/assets/messages-'))
      expect(localeScripts).toHaveLength(locale === 'en' ? 0 : 1)
      if (locale !== 'en') expect(localeScripts[0]).toMatch(new RegExp(`^/assets/messages-${locale}-`))
      expect(initialScripts.length).toBeLessThanOrEqual(3)
    }
    if (locale === 'pt') {
      await expect(page.getByRole('heading', { name: 'Todas as ferramentas', exact: true })).toBeVisible()
      await expect(page.getByText(`${visibleTools.length} ferramentas no total`, { exact: true })).toBeVisible()
      const category = page.getByTestId('category-frontend')
      await category.press('Enter')
      await expect(category).toHaveAttribute('aria-pressed', 'true')
      await expect(page).toHaveURL(/category=frontend/)
      await expect(page.getByTestId('tool-card-css-grid-areas-generator')).toBeVisible()
      const allCategories = category.locator('..').getByRole('button', { name: 'Todas', exact: true })
      await allCategories.press('Enter')
      await expect(page).not.toHaveURL(/category=/)
      await expect(allCategories).toHaveAttribute('aria-pressed', 'true')
      await page.getByTestId('tool-search').fill('zzzz-no-matching-tool')
      await expect(page.getByText('Nenhuma ferramenta encontrada', { exact: true })).toBeVisible()
      for (const [id, term, name] of [
        ['git-cheatsheet', 'repositórios remotos', 'Guia rápido de comandos do Git'],
        ['nginx-cheatsheet', 'configuração do Nginx', 'Guia rápido de configuração do Nginx'],
        ['firewall-cheatsheet', 'firewalls no Linux', 'Guia rápido de firewalls no Linux'],
      ]) {
        await page.getByTestId('tool-search').fill(term)
        await expect(page.getByTestId('tool-card-' + id).getByRole('link', { name })).toBeVisible()
      }
    }
    await page.getByTestId('tool-search').fill(visibleTools.at(-1)!.id)
    await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(1)
    await page.locator('[data-testid^="tool-card-"] a').click()
    await page.getByRole('button', { name: 'Toggle Sidebar' }).click()
    const sheet = page.getByRole('dialog')
    const active = sheet.locator('a[aria-current="page"]')
    await expect(active).toBeVisible()
    await active.click()
    await expect(sheet).toBeHidden()
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.goto(locale === 'en' ? '/' : `/${locale}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-home.png`) })
    await page.getByRole('navigation').scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-pagination.png`) })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
  for (const theme of ['Light', 'Dark']) {
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    await page.getByRole('menuitem', { name: theme, exact: true }).click()
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(page.locator('html')).toHaveClass(new RegExp(theme.toLowerCase()))
    await page.screenshot({ path: info.outputPath(`${theme.toLowerCase()}-desktop.png`), fullPage: false })
  }
})
