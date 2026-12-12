import { expect, test } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true })
for (const [width, height] of [[320,568], [375,812], [390,844], [393,852], [430,932], [768,1024]]) {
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
      if (width === 390 || width === 430) {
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
    await page.getByRole('button', {name:'记账',exact:true}).click()
    const amount = page.getByRole('textbox', {name:'输入记账金额'})
    await amount.fill('123456789.99')
    expect(await amount.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    await amount.fill('12.34')
    await amount.press('Enter')
    await check('home')
    await page.getByRole('button', {name:'支出',exact:true}).tap()
    await expect(amount).toHaveValue('')
    await page.getByRole('button', {name:'关闭提示'}).click()
    await page.getByRole('button', {name:'账本',exact:true}).click()
    await expect(page.locator('.wealth-gauge')).toBeVisible()
    await check('ledger')
    await page.locator('.balance-card').first().tap()
    await expect(page.getByRole('heading',{name:'全部流水'})).toBeVisible()
    await page.getByRole('button', {name:'记账',exact:true}).click()
    await page.getByRole('button', {name:'全部流水'}).click()
    await check('entries')
    await page.getByRole('main').getByRole('button', {name:/设计项目尾款/}).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('dialog')
    await page.getByRole('button', {name:'关闭弹窗'}).click()
    await page.getByRole('button', {name:'设置',exact:true}).click()
    await check('settings')
  })
}
