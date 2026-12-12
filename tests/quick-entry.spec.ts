import { expect, test, type Page } from '@playwright/test'

async function createProject(page: Page, name: string) {
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  await page.getByLabel('项目名称').fill(name)
  await page.getByRole('button', { name: '创建项目', exact: true }).click()
  await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
}

async function record(page: Page, amount: string, income: boolean) {
  for (const digit of amount) await page.getByRole('button', { name: digit, exact: true }).click()
  await page.getByRole('button', { name: income ? '收入' : '支出', exact: true }).click()
  await expect(page.locator('.amount-display output')).toHaveText('0.00')
}

test('连续记账、撤销、项目独立统计与刷新保留', async ({ page }) => {
  await page.goto('/')
  await createProject(page, 'AI订阅服务')
  await page.getByLabel('备注', { exact: true }).fill('客户订阅')
  await record(page, '140', true)
  await expect(page.getByLabel('备注', { exact: true })).toHaveValue('')
  await record(page, '108', false)
  await record(page, '135', true)
  await record(page, '108', false)
  await createProject(page, '交通')
  await record(page, '9.50', false)
  await record(page, '1', true)
  await page.getByRole('button', { name: '撤销', exact: true }).click()
  await expect(page.getByText('已撤销这笔记录')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: '交通', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '账本', exact: true }).click()
  await expect(page.locator('.ledger-net')).toHaveText('¥49.50')
  const card = page.getByRole('link',{name:/AI订阅服务/})
  await expect(card.locator('.balance-net strong')).toHaveText('+¥59.00')
  await expect(card.locator('.balance-values')).toHaveText('支出¥216.00收入¥275.00')
})

test('键盘、小数校验、退格和快捷记账', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: '收入', exact: true })).toBeDisabled()
  await createProject(page, '现金')
  await page.keyboard.type('0..00')
  const amount = page.locator('.amount-display output')
  await expect(amount).toHaveText('0.00')
  await expect(page.getByRole('button', { name: '支出', exact: true })).toBeDisabled()
  await page.keyboard.press('Backspace')
  await page.keyboard.type('1.8')
  await expect(amount).toHaveText('0.01')
  await page.keyboard.press('+')
  await expect(page.getByText('已记收入 ¥0.01')).toBeVisible()
  await page.keyboard.type('100')
  await page.getByRole('button', { name: '删除一位', exact: true }).click()
  await expect(amount).toHaveText('10')
  await page.keyboard.press('-')
  await expect(page.getByText('已记支出 ¥10.00')).toBeVisible()
  // Fast keyboard input can reach the native listener before React paints the final digit.
  await page.evaluate(() => {
    for (const key of ['1', '2', '3', '+']) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    }
  })
  await expect(page.getByText('已记收入 ¥123.00')).toBeVisible()
})

test('首次在线打开后，断网重新打开和记账', async ({ page, context }) => {
  await page.goto('/')
  await createProject(page, '离线账本')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  const offline = await context.newPage()
  await page.close()
  await offline.goto('/')
  await expect(offline.getByRole('button', { name: '离线账本' })).toHaveAttribute('aria-pressed', 'true')
  await record(offline, '12.34', false)
  await offline.reload()
  await offline.getByRole('button', { name: '账本', exact: true }).click()
  await expect(offline.locator('.ledger-net')).toHaveText('−¥12.34')
})

test('正常浏览器资料下的 PWA 安装条件', async ({ playwright, baseURL }, testInfo) => {
  // Chrome does not offer installation in the incognito contexts of ordinary UI tests.
  const context = await playwright.chromium.launchPersistentContext('', {
    ...testInfo.project.use.launchOptions,
    baseURL,
    headless: true,
  })
  try {
    const page = await context.newPage()
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    const cdp = await context.newCDPSession(page)
    expect((await cdp.send('Page.getAppManifest')).errors).toEqual([])
    expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
  } finally {
    await context.close()
  }
})

test('桌面及手机布局，核心按键可见且无遮挡', async ({ page }, testInfo) => {
  for (const [width, height] of [[1280, 800], [1366, 768], [1920, 1080], [1440, 900], [768, 1024], [390, 844], [375, 667], [320, 568]]) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const income = page.getByRole('button', {name: '收入', exact: true})
    await expect(income).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    const navBounds = await page.getByRole('navigation', {name: '主导航'}).boundingBox()
    expect(navBounds).not.toBeNull()
    if (width > 768) {
      expect(navBounds!.y + navBounds!.height).toBeLessThanOrEqual(64)
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(height)
    } else {
      expect(navBounds!.y + navBounds!.height).toBeCloseTo(height, 0)
    }
    if (height >= 667) {
      const visible = await income.evaluate(el => {
        const {x, y, width, height} = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      })
      expect(visible).toBe(true)
    }
    if (width === 1440 || width === 390) await page.screenshot({path: testInfo.outputPath('home-' + width + '.png')})
  }
})

test.describe('手机触屏', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
  test('轻触项目、数字键和支出完成一笔记录', async ({ page }) => {
    await page.goto('/')
    await createProject(page, '日常开销')
    await page.getByRole('button', { name: '日常开销', exact: true }).tap()
    for (const key of ['6', '.', '3', '5']) await page.getByRole('button', { name: key, exact: true }).tap()
    await page.getByRole('button', { name: '支出', exact: true }).tap()
    await page.getByRole('button', { name: '账本', exact: true }).tap()
    await expect(page.locator('.ledger-net')).toHaveText('−¥6.35')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
