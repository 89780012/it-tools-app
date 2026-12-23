import { readFileSync } from 'node:fs'
import { expect, test, type Locator } from '@playwright/test'
import { locales } from '../src/i18n/config'
import { visibleTools } from '../src/lib/tools-config'

const releases: { id: string }[] = JSON.parse(readFileSync(new URL('../src/lib/tool-releases.json', import.meta.url), 'utf8'))
const visibleToolIds = new Set(visibleTools.map(tool => tool.id))
const latestReleases = releases.filter(release => visibleToolIds.has(release.id)).slice(0, 3)

function sampleScene(scene: Locator, offsets: number[]) {
  return scene.evaluate((element, offsets) => {
    const [animation] = element.getAnimations()
    const duration = Number(animation.effect!.getComputedTiming().duration)
    const originalTime = animation.currentTime
    animation.pause()
    try {
      return offsets.map(offset => {
        animation.currentTime = duration * offset
        const { x, y } = element.getBoundingClientRect()
        return { x, y }
      })
    } finally {
      animation.currentTime = originalTime
      animation.play()
    }
  }, offsets)
}

test('cat peeks and jumps in from the right before showing the noticeboard', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/zh/?view=all', { waitUntil: 'domcontentloaded' })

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
  const [walkStart, walkMiddle, walkEnd] = await sampleScene(scene, [0, 0.5, 1])
  expect(walkMiddle.x).toBeLessThan(walkStart.x - 20)
  expect(walkMiddle.x).toBeGreaterThan(walkEnd.x + 20)
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  await expect(page.getByTestId('new-arrivals-confetti').locator('span').first()).toHaveCSS('animation-name', 'notice-confetti')
  await expect(pet).toHaveCSS('position', 'fixed')
  const panel = pet.locator('#new-arrivals-board')
  const panelBox = (await panel.boundingBox())!
  expect(panelBox.x + panelBox.width / 2).toBeCloseTo(720, 0)

  const firstLink = pet.getByRole('link').first()
  const toolName = await firstLink.innerText()
  await firstLink.click()
  await expect(page).toHaveURL(new RegExp(`/zh/tools/${latestReleases[0].id}$`))
  await expect(page.locator('main h1')).toHaveText(toolName)
  await expect(pet).toHaveAttribute('data-phase', 'showing')

  await pet.getByRole('button', { name: '知道了' }).press('Enter')
  await expect(pet).toHaveAttribute('data-phase', 'running')
  const [returnStart, returnMiddle, returnEnd] = await sampleScene(scene, [0, 0.5, 1])
  expect(returnMiddle.x).toBeGreaterThan(returnStart.x + 20)
  expect(returnMiddle.x).toBeLessThan(returnEnd.x - 20)
  expect(returnMiddle.y).toBeGreaterThan(returnStart.y + 20)
  expect(returnMiddle.y).toBeLessThan(returnEnd.y - 20)
  await expect(pet.getByRole('link')).toHaveCount(0)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(cat).toBeFocused()
  const dock = (await cat.boundingBox())!
  expect(dock.x + dock.width).toBeCloseTo(1432, 0)

  await page.locator('header a[href="/zh/changelog"]').click()
  await expect(page).toHaveURL(/\/zh\/changelog$/)
  await expect(page.locator('main').getByText('v1.0.0', { exact: true }).first()).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.toolkitpub.com/zh/changelog')
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  expect(await cat.boundingBox()).toEqual(dock)

  await page.getByRole('button', { name: 'Toggle language' }).click()
  await page.getByRole('menuitem', { name: 'English' }).click()
  await expect(page).toHaveURL(/\/changelog$/)
  await expect(page.locator('main').getByText('Internationalization Expansion with i18n Translator', { exact: true })).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://www.toolkitpub.com/changelog')
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(cat).toHaveAccessibleName('Show new tools')

  await page.getByTestId('header-catalog').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(page.getByRole('heading', { name: 'All tools', exact: true })).toBeVisible()
  await expect(page.getByTestId('view-all')).toHaveAttribute('aria-pressed', 'true')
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

  await page.goto('/')
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  expect(errors).toEqual([])
})

test('homepage noticeboard lists the latest tools with localized links', async ({ page }) => {
  const newToolId = process.env.DAILY_TOOL_RELEASE_ID
  if (newToolId) {
    expect(latestReleases[0]?.id, 'The tool being published must be the newest visible release').toBe(newToolId)
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })

  for (const locale of locales) {
    const prefix = locale === 'en' ? '' : `/${locale}`
    const homepage = prefix || '/'
    const response = await page.goto(homepage, { waitUntil: 'domcontentloaded' })
    const cacheStatus = response?.headers()['cf-cache-status'] ?? 'none'
    const pet = page.getByTestId('new-arrivals')
    await expect(pet).toHaveAttribute('data-phase', 'resting')
    await pet.locator('button[aria-controls="new-arrivals-board"]').click()
    const links = pet.getByRole('link')
    await expect(links, `Noticeboard links on ${homepage} (CF-Cache-Status: ${cacheStatus})`)
      .toHaveCount(latestReleases.length)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
    for (const [index, release] of latestReleases.entries()) {
      const link = links.nth(index)
      await expect(link, `Release link ${index + 1} on ${homepage} (CF-Cache-Status: ${cacheStatus})`)
        .toHaveAttribute('href', `${prefix}/tools/${release.id}`)
      await expect(link).not.toContainText('tools.')
    }
  }
})

test('mobile noticeboard keeps its choreography with reduced motion enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 680, height: 300 })
  await page.goto('/zh/?view=all', { waitUntil: 'domcontentloaded' })
  const pet = page.getByTestId('new-arrivals')
  const scene = pet.locator('.new-arrivals-scene')
  const cat = pet.locator('button[aria-controls="new-arrivals-board"]')
  await expect(pet).toHaveAttribute('data-phase', 'peeking')
  await expect(scene).toHaveCSS('animation-name', 'notice-cat-peek-and-jump')
  const [offscreen, peeking] = await sampleScene(scene, [0, 0.6])
  const catOffset = await scene.evaluate(element => {
    const button = element.querySelector('.notice-cat-button')!
    return button.getBoundingClientRect().x - element.getBoundingClientRect().x
  })
  expect(offscreen.x + catOffset).toBeGreaterThanOrEqual(680)
  expect(peeking.x + catOffset).toBeLessThan(680)
  expect(peeking.x + catOffset).toBeGreaterThan(550)
  await expect(pet).toHaveAttribute('data-phase', 'walking')
  const [walkStart, walkMiddle, walkEnd] = await sampleScene(scene, [0, 0.5, 1])
  expect(walkMiddle.x).toBeLessThan(walkStart.x - 20)
  expect(walkMiddle.x).toBeGreaterThan(walkEnd.x + 20)
  await expect(pet).toHaveAttribute('data-phase', 'showing')
  await expect(pet.locator('#new-arrivals-board')).toHaveCSS('animation-name', 'notice-board-unfold')
  await expect(page.getByTestId('new-arrivals-confetti').locator('span').first()).toHaveCSS('animation-name', 'notice-confetti')
  await expect(cat.locator('.notice-cat-eyes')).toHaveCSS('animation-name', 'none')
  await pet.getByRole('button', { name: '知道了' }).click()
  await expect(scene).toHaveCSS('animation-name', 'notice-cat-exit')
  await expect(pet.locator('.notice-cat-dust')).toHaveCSS('animation-name', 'notice-cat-dust')
  const [returnStart, returnMiddle, returnEnd] = await sampleScene(scene, [0, 0.5, 1])
  expect(returnMiddle.x).toBeGreaterThan(returnStart.x + 20)
  expect(returnMiddle.x).toBeLessThan(returnEnd.x - 20)
  expect(returnMiddle.y).toBeGreaterThan(returnStart.y + 20)
  expect(returnMiddle.y).toBeLessThan(returnEnd.y - 20)
  await expect(pet).toHaveAttribute('data-phase', 'resting')
  await expect(pet.getByRole('link')).toHaveCount(0)
  await expect(cat.locator('.notice-cat-tail')).toHaveCSS('animation-name', 'none')
})

test('a direct tool visit keeps the noticeboard closed until the cat is activated', async ({ page }) => {
  const pet = page.getByTestId('new-arrivals')
  const cat = pet.locator('button[aria-controls="new-arrivals-board"]')
  for (const height of [400, 844]) {
    await page.setViewportSize({ width: 390, height })
    await page.goto(`/tools/${latestReleases[0].id}`)
    await expect(pet).toHaveAttribute('data-phase', 'resting')
    await expect(cat).toHaveAccessibleName('Show new tools')
    await expect(cat).toHaveAttribute('aria-expanded', 'false')
    await expect(pet.getByRole('link')).toHaveCount(0)
    await expect(cat).toHaveCSS('width', '48px')
    await expect(cat).toHaveCSS('height', '48px')
    await cat.press('Enter')
    await expect(pet).toHaveAttribute('data-phase', 'opened')
    await expect(cat).toHaveAttribute('aria-expanded', 'true')
    await expect(pet.getByRole('link')).toHaveCount(3)
    const panel = (await pet.locator('#new-arrivals-board').boundingBox())!
    expect(panel.x + panel.width).toBeCloseTo(382, 0)
    expect(panel.y).toBeGreaterThanOrEqual(8)
    expect(panel.y + panel.height).toBeLessThan((await cat.boundingBox())!.y)
    await pet.getByRole('button', { name: 'Got it' }).press('Enter')
    await expect(pet).toHaveAttribute('data-phase', 'resting')
    await expect(cat).toBeFocused()
  }
})
