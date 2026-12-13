import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import type { Backup } from '../src/types'
import { brandColors, brandFile, brandVariants } from '../src/brand/icons'

async function settings(page: Page) {
  await page.getByRole('button', { name: '设置', exact: true }).click()
}

async function restore(page: Page, backup: Backup) {
  await page.getByRole('button', { name: '数据恢复' }).click()
  await page.getByLabel('选择 JSON 备份文件').setInputFiles({
    name: 'ledger.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
  })
  await page.getByRole('button', { name: '完整恢复', exact: true }).click()
  await page.getByRole('button', { name: '检查完整恢复' }).click()
  await page.getByRole('button', { name: '确认恢复' }).click()
  await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
  await page.getByRole('button', { name: '返回', exact: true }).click()
}

test('十种项目预设、图标自定义、个性化与旧账本兼容', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  await expect(page.getByRole('button',{name:/创建第一个项目/})).toBeVisible()
  await page.getByRole('button', { name: '新建项目', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const presets = dialog.getByRole('group', { name: '项目类型' })
  await expect(presets.getByRole('button')).toHaveCount(10)
  await presets.getByRole('button', { name: '学习科研' }).click()
  await expect(dialog.getByLabel('项目名称')).toHaveValue('学习科研')
  await dialog.getByLabel('项目名称').fill('春季课题')
  await presets.getByRole('button', { name: '工作收入' }).click()
  await expect(dialog.getByLabel('项目名称')).toHaveValue('春季课题')
  await dialog.getByText('自定义图标与颜色').click()
  await dialog.getByRole('button', { name: '书本', exact: true }).click()
  await dialog.getByRole('button', { name: '灰紫', exact: true }).click()
  await page.screenshot({ path: testInfo.outputPath('project.png') })
  await dialog.getByRole('button', { name: '创建项目', exact: true }).click()
  const selected = page.getByRole('button', { name: '春季课题', exact: true })
  await expect(selected).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.type('20-')
  await expect(page.getByText('已记支出 ¥20.00')).toBeVisible()
  await page.keyboard.type('25+')
  await expect(page.getByText('已记收入 ¥25.00')).toBeVisible()
  await settings(page)
  await page.getByRole('button', { name: /外观与个性化/ }).click()
  const mark = page.locator('.brand-home .brand-mark')
  await expect(mark).toHaveAttribute('src', './favicon.svg')
  const theme = await page.locator('html').getAttribute('data-theme')
  for (const key of [...brandVariants, 'red'] as const) {
    const option = page.getByRole('button', { name: brandColors[key].name, exact: true })
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed','true')
    await expect(mark).toHaveAttribute('src', './' + brandFile(key))
    await expect.poll(() => page.locator('link[rel="icon"]').getAttribute('href')).toContain(brandFile(key))
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme!)
  }
  await page.screenshot({ path: testInfo.outputPath('appearance.png') })
  await page.reload()
  await expect(mark).toHaveAttribute('src', './brand/red.svg')
  const downloaded = page.waitForEvent('download')
  await page.getByRole('button', { name: /数据备份/ }).click()
  const backup: Backup = JSON.parse(await readFile((await (await downloaded).path())!, 'utf8'))
  const project = backup.projects[0]
  expect(Object.keys(project).sort()).toEqual(['archived', 'createdAt', 'id', 'name', 'sortOrder'])
  expect(backup.appearance).toEqual({brand:'red', projects:{[project.id]:{icon:'book', color:'#826b88', category:'工作收入'}}})

  await page.getByRole('button', {name:'记账',exact:true}).click()
  await page.getByRole('link', {name:'管理',exact:true}).click()
  await page.getByRole('button', {name:'春季课题',exact:true}).click()
  await expect(page.getByRole('button', {name:'工作收入',exact:true})).toHaveAttribute('aria-pressed','true')
  await page.getByLabel('项目名称').fill('更新后的项目')
  await page.getByRole('button', {name:'旅行出行',exact:true}).click()
  await page.getByText('自定义图标与颜色').click()
  await page.getByRole('button', {name:'房屋',exact:true}).click()
  await page.getByRole('button', {name:'砖红',exact:true}).click()
  await page.getByRole('button', {name:'保存修改'}).click()
  await expect(page.getByRole('button', {name:'更新后的项目'})).toBeVisible()
  await page.getByRole('button', {name:'返回',exact:true}).click()
  await expect(page.getByRole('button', {name:'更新后的项目',exact:true})).toHaveAttribute('aria-pressed','true')
  await page.getByRole('button', {name:'账本',exact:true}).click()
  await expect(page.getByRole('link',{name:/更新后的项目/})).toBeVisible()
  await expect(page.locator('.ledger-subtotals dd')).toHaveText(['¥25.00','¥20.00'])
  await expect(page.locator('.ledger-net')).toHaveText('¥5.00')
  await settings(page)
  const editedDownload = page.waitForEvent('download')
  await page.getByRole('button', {name:/数据备份/}).click()
  const edited: Backup = JSON.parse(await readFile((await (await editedDownload).path())!, 'utf8'))
  expect(edited.projects).toEqual([{...project, name:'更新后的项目'}])
  expect(edited.entries).toEqual(backup.entries)
  expect(edited.appearance?.projects[project.id]).toEqual({category:'旅行出行',icon:'house',color:'#ad665e'})

  const legacy = { ...backup }
  delete legacy.appearance
  await restore(page, legacy)
  await expect(mark).toHaveAttribute('src','./favicon.svg')
  await restore(page, backup)
  await expect(mark).toHaveAttribute('src','./brand/red.svg')
  await page.getByRole('button', { name: '账本', exact: true }).click()
  await expect(page.locator('.ledger-net')).toHaveText('¥5.00')
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await expect(page.locator('.project-options .lucide-book-open')).toBeVisible()

  // Long histories use document scrolling while the page controls stay available.
  const many = { ...backup, entries: Array.from({length: 65}, (_, i) => ({...backup.entries[0], id:'line-' + i})) }
  await settings(page)
  await restore(page, many)
  await page.getByRole('button', { name: '账本', exact: true }).click()
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.getByRole('button',{name:'全部流水'}).click()
  const history = page.getByRole('main')
  const rows = history.locator('.recent-list button')
  await expect(rows).toHaveCount(65)
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 768 })
    await rows.last().scrollIntoViewIfNeeded()
    expect(await page.evaluate(() => document.querySelector('.page-scroll')!.scrollTop || window.scrollY)).toBeGreaterThan(100)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(history.getByRole('heading', { name: '全部流水', level: 1 })).toBeInViewport()
    for (const control of [history.getByRole('button', { name: '返回' }), history.getByRole('combobox')]) {
      const unobstructed = await control.evaluate(el => {
        const rect = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
      })
      expect(unobstructed).toBe(true)
    }
  }
  await history.getByRole('button', { name: '返回' }).click()
  await expect(selected).toBeVisible()
})

test('独立窗口中切换页面并离线选择品牌图标', async ({ playwright, baseURL }, testInfo) => {
  const context = await playwright.chromium.launchPersistentContext('', {
    ...testInfo.project.use.launchOptions, headless: true, viewport: {width: 1280, height: 800},
    args: ['--app=' + baseURL], ignoreDefaultArgs: ['about:blank'],
  })
  try {
    const page = context.pages()[0]
    await expect(page.getByRole('heading', {name:'记账'})).toBeVisible()
    expect(await page.evaluate(() => matchMedia('(display-mode: standalone)').matches)).toBe(true)
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
    await context.setOffline(true)
    await settings(page)
    await page.getByRole('button', { name: /外观与个性化/ }).click()
    await page.getByRole('button', {name:'拾元蓝'}).click()
    await expect(page.locator('.brand-preview img')).toHaveAttribute('src','./brand/blue.svg')
    await page.reload()
    await expect(page.locator('.brand-home img')).toHaveAttribute('src','./brand/blue.svg')
    await expect.poll(() => page.locator('.brand-home img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    await page.getByRole('button', {name:'记账',exact:true}).click()
    await expect(page.getByRole('button', {name:'收入',exact:true})).toBeInViewport()
  } finally { await context.close() }
})
