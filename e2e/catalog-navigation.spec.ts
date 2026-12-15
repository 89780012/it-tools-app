import { test, expect } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { visibleTools, visibleToolsConfig } from '../src/lib/tools-config'

test('changing language preserves catalog filters, view, page and fragment', async ({ page }) => {
  const suffix = '?q=JSON&category=json-tools&view=favorites&page=2#tools'
  await page.goto(`/zh${suffix}`)
  const language = page.getByRole('button', { name: 'Toggle language' })
  await language.click()
  await page.getByRole('menuitem', { name: 'English', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/' && url.search + url.hash === suffix)
  await expect(page.getByTestId('tool-search')).toHaveValue('JSON')
  await expect(page.getByTestId('view-favorites')).toHaveAttribute('aria-pressed', 'true')
  await language.click()
  await page.getByRole('menuitem', { name: '中文', exact: true }).click()
  await expect(page).toHaveURL(url => url.pathname === '/zh' && url.search + url.hash === suffix)
})

test('localized catalog search becomes editable when the dictionary is ready', async ({ page }) => {
  const productionDictionaries: string[] = []
  page.on('request', request => {
    const locale = /\/assets\/messages-([a-z]+)-[\w-]+\.js$/.exec(new URL(request.url()).pathname)?.[1]
    if (locale) productionDictionaries.push(locale)
  })
  let releaseDictionary!: () => void
  const dictionaryReady = new Promise<void>(resolve => { releaseDictionary = resolve })
  const dictionary = /\/(?:assets\/messages-ar-[\w-]+\.js|src\/i18n\/messages\/ar\.json)(?:\?|$)/
  await page.route(dictionary, async route => {
    await dictionaryReady
    await route.continue()
  })
  const search = page.getByTestId('tool-search')
  let prerendered = false
  try {
    const [response] = await Promise.all([
      page.goto('/ar', { waitUntil: 'domcontentloaded' }),
      page.waitForRequest(dictionary),
    ])
    prerendered = (await response!.text()).includes('data-testid="tool-search"')
    if (prerendered) {
      await expect(search).toBeDisabled()
    } else {
      await expect(search).toHaveCount(0)
    }
  } finally {
    releaseDictionary()
  }
  await expect(search).toBeEnabled()
  await search.fill('wav-file-inspector')
  await expect(page.getByTestId('tool-card-wav-file-inspector').getByRole('link'))
    .toHaveAttribute('href', '/ar/tools/wav-file-inspector')
  if (prerendered) {
    await expect(page.locator('link[rel="modulepreload"][href^="/assets/messages-ar-"]')).toHaveCount(1)
    expect(productionDictionaries).toEqual(['ar'])
    await page.getByRole('button', { name: 'Toggle language' }).click()
    await page.getByRole('menuitem', { name: 'English', exact: true }).click()
    await expect(search).toHaveValue('wav-file-inspector')
    await expect(page.getByTestId('tool-card-wav-file-inspector').getByRole('link'))
      .toHaveAttribute('href', '/tools/wav-file-inspector')
    expect(productionDictionaries).toEqual(['ar', 'en'])
  }
})

const earlyJsonPaths = [
  '/tools/json-formatter',
  '/tools/json-visualizer',
  '/tools/json-generator',
  '/tools/json-diff',
  '/tools/json-key-fixer',
  '/tools/jsonpath-query',
  '/tools/json-schema-validator',
  '/tools/json-merge-patch',
]

test('catalog pages, category navigation and global search remain reachable', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByRole('main')).toHaveCount(1)
  const sidebar = page.locator('[data-slot="sidebar-container"]')
  const sidebarCategoryIds = await sidebar.getByTestId(/^sidebar-category-/).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('data-testid')?.replace('sidebar-category-', '')),
  )
  expect(sidebarCategoryIds.slice(0, 12)).toEqual([
    'developer', 'json-converters', 'json-tools', 'image', 'generators', 'docker',
    'text', 'crypto', 'network', 'time', 'api', 'frontend',
  ])
  const catalogCategoryIds = await page.locator('main [data-testid^="category-"]').evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('data-testid')?.replace('category-', '')),
  )
  expect(catalogCategoryIds).toEqual(sidebarCategoryIds)
  const jsonCategory = sidebar.getByTestId('sidebar-category-json-tools')
  const jsonLinks = jsonCategory.locator('..').locator('a[href*="/tools/"]')
  await expect(jsonCategory).toHaveAttribute('aria-expanded', 'true')
  await expect(jsonLinks).toHaveCount(earlyJsonPaths.length)
  expect(await jsonLinks.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(earlyJsonPaths)
  const favorite = sidebar.getByTestId('sidebar-favorite-json-formatter')
  await expect(favorite).toHaveCSS('opacity', '0')
  await jsonLinks.first().focus()
  await page.keyboard.press('Tab')
  await expect(favorite).toBeFocused()
  await expect(favorite).toHaveCSS('opacity', '1')
  await favorite.blur()
  await jsonLinks.first().hover()
  await expect(favorite).toHaveCSS('opacity', '1')
  await expect(sidebar.getByTestId('sidebar-favorite-json-visualizer')).toHaveCSS('opacity', '0')
  await favorite.click()
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(/\/$/)
  await page.getByTestId('view-favorites').click()
  await expect(favorite).toHaveCSS('opacity', '1')
  await expect.poll(() => favorite.locator('svg').evaluate(icon => {
    const style = getComputedStyle(icon)
    return style.fill === style.color
  })).toBe(true)
  await expect(page.getByTestId('tool-card-json-formatter')).toBeVisible()
  await favorite.click()
  await expect(page.getByTestId('tool-card-json-formatter')).toHaveCount(0)
  await page.getByTestId('header-catalog').hover()
  await expect(favorite).toHaveCSS('opacity', '0')
  await expect(sidebar.getByRole('heading', { name: 'Classic tools' })).toHaveCount(0)
  const sidebarHeader = await sidebar.locator('[data-slot="sidebar-header"]').boundingBox()
  const topHeader = await page.getByRole('banner').boundingBox()
  expect(topHeader!.height).toBe(52)
  expect(sidebarHeader!.y + sidebarHeader!.height).toBe(topHeader!.y + topHeader!.height)

  const textCategory = sidebar.getByTestId('sidebar-category-text')
  await textCategory.click()
  const textLinks = textCategory.locator('..').locator('a[href*="/tools/"]')
  await expect(textLinks.nth(0)).toHaveAttribute('href', '/tools/base64-encoder-decoder')
  await expect(textLinks.nth(1)).toHaveAttribute('href', '/tools/url-encoder-decoder')

  const developerCategory = sidebar.getByTestId('sidebar-category-developer')
  await developerCategory.click()
  const developerLinks = developerCategory.locator('..').locator('a[href*="/tools/"]')
  await expect(developerLinks).toHaveCount(8)
  await expect(developerLinks.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  await sidebar.getByTestId('sidebar-browse-developer').click()
  await expect(page.getByTestId('category-developer')).toHaveAttribute('aria-pressed', 'true')
  const developerPaths = await developerLinks.evaluateAll(links => links.map(link => link.getAttribute('href')))
  const cardLinks = page.locator('[data-testid^="tool-card-"] a')
  await expect(cardLinks.first()).toHaveAttribute('href', '/tools/git-cheatsheet')
  expect((await cardLinks.evaluateAll(links => links.map(link => link.getAttribute('href')))).slice(0, developerPaths.length))
    .toEqual(developerPaths)
  const trigger = page.getByRole('button', { name: 'Toggle Sidebar' })
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await expect(sidebar).toHaveAttribute('inert', '')
  await expect(developerCategory).not.toBeInViewport()
  await trigger.click()
  await expect(developerCategory).toBeVisible()
  await page.getByTestId('header-catalog').click()
  await expect(page.getByRole('heading', { name: 'All tools', exact: true })).toBeVisible()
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
  const filter = page.getByTestId(`category-${category.id}`)
  await filter.click()
  await expect(filter).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(new RegExp(`category=${category.id}`))
  await expect(page.locator('[data-testid^="tool-card-"]')).toHaveCount(Math.min(36, category.tools.length))
  const lastInCategory = category.tools.at(-1)!
  await page.getByTestId('tool-search').fill(lastInCategory.id)
  await page.getByTestId(`tool-card-${lastInCategory.id}`).getByRole('link').click()
  await expect(page).toHaveURL(new RegExp(`${lastInCategory.path}$`))
  const lastTool = visibleTools.at(-1)!
  await page.goto('/')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill(lastTool.id)
  await dialog.locator(`a[href="${lastTool.path}"]`).click()
  await expect(page).toHaveURL(new RegExp(`${lastTool.path}$`))
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(sidebar.locator('a[aria-current="page"]')).toHaveAttribute('href', lastTool.path)
  const sidebarBounds = await sidebar.boundingBox()
  const mainBounds = await page.locator('header + main').boundingBox()
  expect(mainBounds!.x).toBeGreaterThanOrEqual(sidebarBounds!.x + sidebarBounds!.width - 1)
  expect(errors).toEqual([])
})

test('search beyond first page, mobile navigation, RTL and themes', async ({ page }, info) => {
  for (const locale of locales) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(locale === 'en' ? '/' : `/${locale}`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
    await expect(page.getByTestId('tool-search')).toBeVisible()
    const search = page.getByTestId('tool-search')
    await expect(search).toBeEnabled()
    await expect.poll(() => search.evaluate(input => innerHeight - input.getBoundingClientRect().top))
      .toBeGreaterThan(70)
    const initialScripts = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(resource => new URL(resource.name).pathname)
      .filter(pathname => pathname.startsWith('/assets/') && pathname.endsWith('.js')))
    if (initialScripts.some(pathname => pathname.startsWith('/assets/index-'))) {
      const localeScripts = initialScripts.filter(pathname => pathname.startsWith('/assets/messages-'))
      expect(localeScripts).toHaveLength(1)
      expect(localeScripts[0]).toMatch(new RegExp(`^/assets/messages-${locale}-`))
      expect(initialScripts.length).toBeLessThanOrEqual(3)
    }
    if (locale === 'pt') {
      await page.getByTestId('header-catalog').click()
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
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.getByTestId('header-catalog').click()
    await expect(search).toBeVisible()
    await expect(page.getByTestId('view-all')).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    await page.screenshot({ path: info.outputPath(`${locale}-mobile-home.png`) })
    await page.getByTestId('header-catalog').click()
    await page.locator('main nav').scrollIntoViewIfNeeded()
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

test('Chinese catalog supports favorites and ranked keyboard search', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/zh')
  await expect(page.getByRole('heading', { name: '全部工具', exact: true })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'Toggle Sidebar' })
  await trigger.click()
  const drawer = page.getByRole('dialog')
  const jsonCategory = drawer.getByTestId('sidebar-category-json-tools')
  await expect(jsonCategory).toHaveAttribute('aria-expanded', 'true')
  const links = jsonCategory.locator('..').locator('a[href*="/tools/"]')
  await expect(links).toHaveCount(earlyJsonPaths.length)
  expect(await links.evaluateAll(items => items.map(link => link.getAttribute('href'))))
    .toEqual(earlyJsonPaths.map(path => `/zh${path}`))
  const sidebarFavorite = drawer.getByTestId('sidebar-favorite-json-formatter')
  await sidebarFavorite.click()
  await expect(sidebarFavorite).toHaveAttribute('aria-pressed', 'true')
  await expect(drawer).toBeVisible()
  await expect(page).toHaveURL(/\/zh$/)
  await links.first().click()
  await expect(drawer).toBeHidden()
  await expect(page.getByTestId('tool-page-favorite')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('header-catalog').click()
  await page.getByTestId('view-favorites').click()
  await expect(page.getByTestId('tool-card-json-formatter')).toBeVisible()
  await page.getByTestId('view-all').click()
  await page.getByTestId('tool-search').fill('JSON')
  await expect(page.getByTestId('tool-card-json-formatter')).toBeVisible()
  expect(await page.locator('[data-testid^="tool-card-"]').first().getAttribute('data-testid')).toBe('tool-card-json-formatter')
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('美化 JSON')
  await page.keyboard.press('ArrowDown')
  await expect(dialog.locator('a[href="/zh/tools/json-formatter"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/zh\/tools\/json-formatter$/)
})

test('narrow tool headers keep the catalog and favorite controls separate', async ({ page }, info) => {
  const names = { es: 'Todas las herramientas', pt: 'Todas as ferramentas', ar: 'جميع الأدوات' }
  const catalog = page.getByTestId('header-catalog')
  const favorite = page.getByTestId('tool-page-favorite')

  for (const [locale, name] of Object.entries(names)) {
    const path = `/${locale}`
    await page.setViewportSize({ width: 320, height: 844 })
    await page.goto(`${path}/tools/json-formatter`)
    await expect(catalog).toHaveAccessibleName(name)
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')

    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 })
      const catalogBox = (await catalog.boundingBox())!
      const favoriteBox = (await favorite.boundingBox())!
      if (locale === 'ar') expect(favoriteBox.x + favoriteBox.width).toBeLessThanOrEqual(catalogBox.x)
      else expect(catalogBox.x + catalogBox.width).toBeLessThanOrEqual(favoriteBox.x)
    }

    await page.setViewportSize({ width: 320, height: 844 })
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('banner').screenshot({ path: info.outputPath(`${locale}-320px-header.png`) })
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    await catalog.click()
    await expect(page).toHaveURL(url => url.pathname === path)
  }
})
