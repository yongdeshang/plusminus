import { expect, test } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true })
for (const [width, height] of [[360,800],[375,667],[402,874],[440,956],[320,568], [375,812], [390,844], [393,852], [430,932], [768,1024]]) {
  test(`移动端四页与流水编辑 ${width}×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height })
    const stamp = new Date().toISOString()
    const projects = ['设计工作室', '日常生活', '旅行交通住宿与出行费用'].map((name, i) => ({
      id: String(i), name, sortOrder: i, archived: false, createdAt: stamp,
    }))
    const entries = ['设计项目尾款', '午餐', '往返车票'].map((note, i) => ({
      id: String(i), projectId: String(i), note, amountCents: [320000,-3850,-18600][i],
      occurredAt: stamp, createdAt: stamp, updatedAt: stamp,
    }))
    const backup = { format: 'plusminus-ledger', version: 1, exportedAt: stamp, projects, entries,
      preferences: { theme: 'system', selectedProjectId: '0', wealth: {
        target: 1000000, initial: 0, enabled: true, hidden: false, start: '2025-01-01',
      } } }
    async function check(name: string) {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (width === 390 || width === 430 || width === 402) {
        await page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })
      }
    }
    await page.goto('/#settings')
    await page.getByRole('button', {name:'数据恢复'}).click()
    await page.getByLabel('选择 JSON 备份文件').setInputFiles({
      name: '移动验收.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)),
    })
    await page.getByRole('button', {name:'完整恢复',exact:true}).click()
    await page.getByRole('button', {name:'检查完整恢复'}).click()
    await page.getByRole('button', {name:'确认恢复'}).click()
    await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
    const back = page.getByRole('button',{name:'返回',exact:true})
    await back.click()
    await back.click()
    const amount = page.getByRole('textbox', {name:'输入记账金额'})
    await amount.fill('123456789.99')
    expect(await amount.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await amount.fill('12.34')
    await amount.press('Enter')
    await check('home')
    const nav = page.locator('.main-nav')
    const header = page.locator('.masthead')
    const bar = await header.boundingBox()
    const tabs = () => nav.locator('button').evaluateAll(buttons => buttons.map(button => {
      const {x,y,width,height} = button.getBoundingClientRect()
      return {x,y,width,height,direction:getComputedStyle(button).flexDirection}
    }))
    const homeTabs = await tabs()
    expect(homeTabs).toHaveLength(2)
    for (const tab of homeTabs) {
      expect(tab.width).toBe(width / 2)
      expect(tab.direction).toBe('column')
    }
    await expect(page.locator('.page-intro h1')).toBeHidden()
    await expect(page.locator('.today')).toBeVisible()
    const card = await page.locator('.calculator').boundingBox()
    await page.getByRole('button', {name:'支出',exact:true}).tap()
    await expect(amount).toHaveValue('')
    await page.getByRole('button', {name:'关闭提示'}).click()
    await page.getByRole('button', {name:'账本',exact:true}).click()
    await expect(page.locator('.wealth-gauge')).toBeVisible()
    expect(await tabs()).toEqual(homeTabs)
    expect(await header.boundingBox()).toEqual(bar)
    await expect(page.locator('.ledger-title')).toBeHidden()
    for (const panel of ['.wealth', '.cash-analysis']) {
      const box = await page.locator(panel).boundingBox()
      expect(box?.x).toBe(card?.x)
      expect(box?.width).toBe(card?.width)
    }
    await check('ledger')
    if (width === 402) {
      await page.locator('.cash-analysis').scrollIntoViewIfNeeded()
      await check('analysis')
    }
    await page.locator('.balance-card').first().tap()
    await expect(page.getByRole('heading',{name:'全部流水'})).toBeVisible()
    await expect(nav).toBeHidden()
    await back.click()
    await page.getByRole('button', {name:'记账',exact:true}).click()
    await page.getByRole('button', {name:'全部流水'}).click()
    await check('entries')
    await page.getByRole('main').getByRole('button', {name:/设计项目尾款/}).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('dialog')
    await page.getByRole('button', {name:'关闭弹窗'}).click()
    await back.click()
    await page.getByRole('button',{name:'账本',exact:true}).click()
    await page.getByRole('button', {name:'设置',exact:true}).click()
    await check('settings')
    await expect(page.locator('.settings-toggle')).toBeHidden()
    expect(await header.boundingBox()).toEqual(bar)
    await expect(nav).toBeHidden()
    await page.getByRole('button',{name:/外观与个性化/}).click()
    await expect(page.getByRole('heading',{name:'外观与个性化'})).toBeVisible()
    await back.click()
    await back.click()
    await expect(page.locator('.ledger-page')).toBeVisible()
    await expect(page.locator('.settings-toggle')).toBeVisible()
  })
}

test('安全区、短视口输入、空账本和二级导航', async ({page, context}) => {
  await page.setViewportSize({width:393,height:852})
  const session = await context.newCDPSession(page)
  await session.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:47,bottom:34}})
  await page.goto('/#home')
  await expect(page.locator('.income')).toBeDisabled()
  await expect(page.locator('.project-first')).toBeVisible()
  const top = page.locator('.masthead-inner')
  const nav = page.locator('.main-nav')
  expect((await top.boundingBox())!.y).toBe(47)
  expect((await nav.boundingBox())!.y).toBe(852-59-34)
  const note = page.getByLabel('备注',{exact:true})
  await note.fill('小屏测试')
  await page.setViewportSize({width:393,height:420})
  await expect(note).toBeInViewport({ratio:0.99})
  await page.setViewportSize({width:393,height:852})
  await page.locator('.settings-toggle').click()
  await page.getByRole('button',{name:/项目管理/}).click()
  await expect(nav).toBeHidden()
  const title = (await page.locator('.pm-set-header h1').boundingBox())!
  expect(title.x + title.width/2).toBe(393/2)
  const back = page.getByRole('button',{name:'返回',exact:true})
  await back.click()
  await back.click()
  await expect(nav).toBeVisible()
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(page.getByRole('button',{name:'设置目标'})).toBeVisible()
  await expect(page.locator('.wealth-gauge')).toHaveCount(0)
})
