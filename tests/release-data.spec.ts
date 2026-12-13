import { appVersion } from '../src/version'
import { expect, test, type Page } from '@playwright/test'
import type { Backup } from '../src/types'
import { readFile } from 'node:fs/promises'

const stamp = '2024-01-01T03:00:00.000Z'
const original: Backup = {
  format: 'plusminus-ledger', version: 1, exportedAt: stamp,
  projects: [{id:'p', name:'验收项目', sortOrder:0, archived:false, createdAt:stamp}],
  entries: [{id:'e', projectId:'p', amountCents:12345, note:'验收记录', occurredAt:stamp, createdAt:stamp, updatedAt:stamp}],
  preferences: {selectedProjectId:'p',theme:'system'},
}
async function load(page: Page, file: Backup) {
  await page.getByLabel('选择 JSON 备份文件').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
  await expect(page.getByText('备份时间', {exact:true})).toBeVisible()
}
async function readStore(page: Page, name: string) {
  return page.evaluate(async store => {
    const db = await new Promise<IDBDatabase>((resolve,reject) => {
      const req = indexedDB.open('plusminus-ledger'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error)
    })
    try {
      return await new Promise<unknown[]>((resolve,reject) => {
        const req = db.transaction(store).objectStore(store).getAll()
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error)
      })
    } finally { db.close() }
  }, name)
}
async function settings(page: Page) {
  await page.goto('./#settings')
  await page.getByRole('button', {name:'数据恢复'}).click()
}

test('财富等级、主题、取消和窄屏操作栏', async ({page},info) => {
  const {brandVariants,brandColors} = await import('../src/brand/icons')
  await page.goto('/#ledger')
  await page.getByRole('button',{name:'设置目标'}).click()
  const presets = page.locator('.wealth-presets button')
  const amount = page.getByLabel('目标金额（元）')
  await expect(presets.locator('span')).toHaveText(['积累起步','初步积累','稳步积累','持续增长','百万里程碑','财富进阶','深度积累','长期目标'])
  for (const [i,n] of [1,10,30,50,100,300,500,1000].entries()) {
    await presets.nth(i).click()
    await expect(amount).toHaveValue((n*10000).toFixed(2))
  }
  await presets.nth(1).click()
  await page.getByLabel('初始积累（元）').fill('16850.25')
  await page.getByLabel('起算日期').fill('2026-12-05')
  const save = page.getByRole('button',{name:'保存',exact:true})
  await save.click()
  const adjust = page.getByRole('button',{name:'调整目标'})
  // Wait for the asynchronous save before testing persistence across reload.
  await expect(adjust).toBeVisible()
  await page.reload()
  await adjust.click()
  await amount.fill('123.45')
  await page.getByRole('button',{name:'取消'}).click()
  for (const brand of brandVariants) {
    await page.goto('/#settings')
    await page.getByRole('button',{name:/外观与个性化/}).click()
    const choice = page.getByRole('button',{name:brandColors[brand].name})
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed','true')
    await page.goto('/#ledger')
    await adjust.click()
    await expect(amount).toHaveValue('100000.00')
    await expect(page.getByLabel('初始积累（元）')).toHaveValue('16850.25')
    await expect(page.getByLabel('起算日期')).toHaveValue('2026-12-05')
    const color = brandColors[brand].base.match(/\w\w/g)!.map(x=>parseInt(x,16)).join(', ')
    await expect(save).toHaveCSS('background-color','rgb('+color+')')
    await expect(presets.nth(1)).toHaveCSS('background-color','rgb('+color+')')
    if(brand==='blue'){
      for(const [width,height] of [[1280,720],[390,844],[320,568],[375,420]]){
        await page.setViewportSize({width,height})
        await expect(save).toBeInViewport({ratio:1})
        const body = page.locator('.goal-body')
        expect(await body.evaluate(el=>el.scrollWidth-el.clientWidth)).toBe(0)
        if(height>=720) expect(await body.evaluate(el=>el.scrollHeight-el.clientHeight)).toBe(0)
        await page.screenshot({path:info.outputPath('goal-'+width+'.png')})
        await body.evaluate(el=>el.scrollTop=el.scrollHeight)
        await expect(save).toBeInViewport({ratio:1})
      }
      await page.setViewportSize({width:1280,height:720})
    }
    await page.getByRole('button',{name:'取消'}).click()
  }
})

test('财富目标设置、隐私、迁移、离线及响应式', async ({page, context}, info) => {
  await page.goto('./#ledger')
  const card = page.getByRole('region',{name:'财富总览'})
  await card.getByRole('button',{name:'设置目标'}).click()
  for (const name of ['1万元','10万元','30万元','50万元','100万元','300万元','500万元','1000万元']) {
    const option = page.getByRole('button',{name,exact:true})
    await option.click()
    await expect(option).toHaveAttribute('aria-pressed','true')
  }
  for (const invalid of ['0','-1','1.234','90071992547409.92']) {
    await page.getByLabel('目标金额（元）').fill(invalid)
    await page.getByRole('button',{name:'保存',exact:true}).click()
    await expect(page.getByRole('alert')).toBeVisible()
  }
  await page.getByRole('button',{name:'10万元',exact:true}).click()
  await page.getByLabel('初始积累（元）').fill('50000')
  await page.getByLabel('起算日期').fill('2024-01-01')
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(card.locator('.wealth-total strong')).toHaveText('¥50,000.00')
  const file = structuredClone(original)
  const amounts = [250000,-36000,40000,-55000,375000,-120000,90000,-7000,610000,-245000,45000,-97000,320000,-90000,770000]
  file.entries = amounts.map((amountCents,i) => ({
    ...original.entries[0], id:String(i), amountCents,
    occurredAt:'2024-01-'+String(i+1).padStart(2,'0')+'T12:00:00.000Z',
  }))
  file.entries.push({...original.entries[0], id:'before',amountCents:100,occurredAt:'2023-12-30T00:00:00.000Z'})
  file.preferences.wealth = {enabled:true, hidden:true, initial:0,target:1,start:'2024-01-01'}
  await settings(page)
  await load(page,file)
  await page.getByRole('button',{name:'确认合并'}).click()
  await expect(page.getByText(/合并完成/)).toBeVisible()
  await page.getByRole('button',{name:'关闭提醒'}).click()
  await page.getByRole('button',{name:'返回',exact:true}).click()
  await page.getByRole('button',{name:/外观与个性化/}).click()
  await page.getByRole('button',{name:'拾元蓝'}).click()
  await page.goto('./#ledger')
  await expect(card.locator('.wealth-fill')).toHaveCSS('stroke','rgb(70, 102, 129)')
  await expect(card.locator('.wealth-reading strong')).toHaveText('68.50%')
  await expect(card.locator('.wealth-gauge .wealth-reading small')).toHaveText('目标完成度')
  await expect(card.locator(':scope > .wealth-total')).toContainText('当前积累')
  await expect(card.locator('.wealth-gauge svg')).toHaveCSS('stroke-width','9px')
  await expect(card.locator('.wealth-detail')).toContainText('¥31,500.00')
  await page.getByLabel('时间筛选').selectOption('all')
  await expect(card.locator('.wealth-total strong')).toHaveText('¥68,500.00')
  for (const [width,height] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1024,768],[430,932],[390,844],[375,812],[320,667]]) {
    await page.setViewportSize({width,height})
    const cards = await page.locator('.ledger-page>section').evaluateAll(els => els.map(el=>el.getBoundingClientRect().toJSON()))
    expect(cards[0].width).toBeCloseTo(cards[1].width,0)
    expect(cards[1].top).toBeGreaterThan(cards[0].bottom)
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.evaluate(()=>window.scrollTo(0,0))
    await expect(page.locator('.balance-track').first()).toBeVisible()
    const sizes = await page.locator('.wealth-total strong,.ledger-net').evaluateAll(els=>els.map(el=>parseFloat(getComputedStyle(el).fontSize)))
    expect(sizes[0]).toBeGreaterThan(sizes[1])
    await page.screenshot({path:info.outputPath('ledger-'+width+'.png'),fullPage:width>650})
    if(width<=650){
      await page.locator('.page-scroll').evaluate(el=>el.scrollTop=el.scrollHeight)
      await page.screenshot({path:info.outputPath('ledger-'+width+'-analysis.png')})
    }
  }
  await page.setViewportSize({width:1280,height:720})
  await page.goto('./#settings')
  await expect(page.getByRole('heading',{name:'数据与备份'})).toBeVisible()
  await expect(page.locator('.settings-groups .pm-set-row').filter({hasText:'本地存储'}).locator('svg')).toHaveCount(0)
  await page.screenshot({path:info.outputPath('settings-groups.png'),fullPage:true})
  await page.goto('./#ledger')
  await card.getByRole('button',{name:'隐藏财富金额'}).click()
  await expect(card.getByText('财富金额已隐藏')).toBeVisible()
  await page.reload()
  await expect(card.getByText('财富金额已隐藏')).toBeVisible()
  await expect(card.locator('svg.wealth-fill,.wealth-gauge,.wealth-stages')).toHaveCount(0)
  await card.getByRole('button',{name:'显示财富金额'}).click()
  await card.getByRole('button',{name:'调整目标'}).click()
  await page.getByRole('button',{name:'关闭财富目标'}).click()
  await card.getByRole('button',{name:'重新开启'}).click()
  await expect(page.getByLabel('目标金额（元）')).toHaveValue('100000.00')
  await page.getByLabel('目标金额（元）').fill('68500')
  await page.getByRole('button',{name:'保存',exact:true}).click()
  await expect(card.locator('.wealth-reading')).toContainText('目标已达成')
  await expect(card.locator('.wealth-stages')).toContainText('自定义')
  await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
  await context.setOffline(true)
  await page.reload()
  await expect(card.locator('.wealth-reading strong')).toHaveText('100.00%')
  await context.setOffline(false)
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.keyboard.type('68500-')
  await expect(page.getByText('已记支出 ¥68,500.00')).toBeVisible()
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(card.locator('.wealth-reading strong')).toHaveText('0.00%')
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.locator('.recent-list button').first().click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('金额（元）').fill('68501')
  await editor.getByRole('button',{name:'保存修改'}).click()
  await expect(editor).toHaveCount(0)
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(card.locator('.wealth-total strong')).toHaveText('−¥1.00')
  await expect(card.locator('.wealth-fill')).toHaveAttribute('opacity','0')
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.locator('.recent-list button').first().click()
  await editor.getByRole('button',{name:'收入',exact:true}).click()
  await editor.getByLabel('金额（元）').fill('68500')
  await editor.getByRole('button',{name:'保存修改'}).click()
  await expect(editor).toHaveCount(0)
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(card.locator('.wealth-reading strong')).toHaveText('200.00%')
  await expect(card.locator('.wealth-detail')).toContainText('超出目标')
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.locator('.recent-list button').first().click()
  await editor.getByRole('button',{name:'删除流水'}).click()
  await editor.getByRole('button',{name:'确认删除'}).click()
  await expect(editor).toHaveCount(0)
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(card.locator('.wealth-reading strong')).toHaveText('100.00%')
  await settings(page)
  await load(page,file)
  await page.getByRole('button',{name:'完整恢复',exact:true}).click()
  await page.getByRole('button',{name:'检查完整恢复'}).click()
  await page.getByRole('button',{name:'确认恢复'}).click()
  await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
  await page.goto('./#ledger')
  await expect(card.getByText('财富金额已隐藏')).toBeVisible()
  await settings(page)
  await load(page,original)
  await page.getByRole('button',{name:'完整恢复',exact:true}).click()
  await page.getByRole('button',{name:'检查完整恢复'}).click()
  await page.getByRole('button',{name:'确认恢复'}).click()
  await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
  await page.goto('./#ledger')
  await expect(card.getByRole('button',{name:'设置目标'})).toBeVisible()
})

test('窄屏放大文字时可查看长金额、选择长项目并操作目标弹窗', async ({page}) => {
  const file = structuredClone(original)
  file.projects[0].name = '家庭日常与长途出行共同项目开支记录'
  file.preferences.theme = 'dark'
  file.preferences.backupReminders = false
  file.preferences.wealth = {
    enabled:true, hidden:false, target:Number.MAX_SAFE_INTEGER-500,
    initial:Number.MAX_SAFE_INTEGER-100, start:'2024-01-01',
  }
  await settings(page)
  await load(page,file)
  for (const name of ['完整恢复','检查完整恢复','确认恢复']) {
    await page.getByRole('button',{name,exact:true}).click()
  }
  await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
  await page.goto('./#ledger')
  await page.setViewportSize({width:320,height:568})
  await expect(page.locator('.balance-card').first()).toBeVisible()
  await page.getByLabel('时间筛选').selectOption('all')
  await page.addStyleTag({content:':root{font-size:125%}'})
  await expect(page.locator('.wealth-reading')).toContainText('目标已达成')
  await expect(page.locator('.project-matrix')).toContainText(file.projects[0].name)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  for(const selector of ['.wealth-total strong','.ledger-net','.wealth-detail b','.wealth-reading']) {
    for(const element of await page.locator(selector).all()) {
      expect(await element.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
    }
  }
  await page.getByRole('button',{name:'调整目标'}).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button',{name:'取消',exact:true}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('./#settings')
  await page.addStyleTag({content:':root{font-size:150%}'})
  await expect(page.getByRole('button',{name:'关于加减'})).toBeVisible()
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('首次账本满 30 天提醒，推迟后按新的 30 天重新计算', async ({page}) => {
  const opened = Date.parse(stamp)
  const day = 24 * 60 * 60 * 1000
  await page.clock.setFixedTime(new Date(opened))
  await settings(page)
  await load(page, original)
  await page.getByRole('button', { name: '确认合并' }).click()
  await expect(page.getByText('合并完成，新增 1 个项目、1 笔流水')).toBeVisible()
  const reminder = page.getByRole('complementary', { name: '备份提醒' })
  await page.clock.setFixedTime(new Date(opened + 30 * day - 1000))
  await page.reload()
  await expect(page.getByRole('button', { name: '数据恢复' })).toBeVisible()
  await expect(reminder).toHaveCount(0)
  await page.clock.setFixedTime(new Date(opened + 30 * day))
  await page.reload()
  await reminder.getByRole('button', { name: '30 天后提醒' }).click()
  await expect(reminder).toHaveCount(0)
  await page.clock.setFixedTime(new Date(opened + 59 * day))
  await page.reload()
  await expect(page.getByRole('button', { name: '数据恢复' })).toBeVisible()
  await expect(reminder).toHaveCount(0)
  await page.clock.setFixedTime(new Date(opened + 60 * day))
  await page.reload()
  await expect(reminder).toBeVisible()
})
test('合并幂等、命名冲突、回滚及恢复确认期间的其他窗口写入', async ({page, context}) => {
  await settings(page)
  for (const count of [1,0]) {
    await load(page,original)
    await page.getByRole('button',{name:'确认合并'}).click()
    await expect(page.getByText('合并完成，新增 '+count+' 个项目、'+count+' 笔流水')).toBeVisible()
  }
  const conflict = structuredClone(original)
  conflict.entries[0].note = '同编号的不同内容'
  await load(page,conflict)
  await expect(page.getByRole('button',{name:'确认合并'})).toBeDisabled()
  await expect(page.getByText(/发现 1 项内容冲突/)).toBeVisible()
  await page.getByRole('button',{name:'完整恢复',exact:true}).click()
  await page.getByRole('button',{name:'检查完整恢复'}).click()
  const other = await context.newPage()
  await other.goto('./')
  await expect(other.getByRole('button',{name:'验收项目',exact:true})).toBeVisible()
  await other.keyboard.type('1+')
  await expect(other.getByText('已记收入 ¥1.00')).toBeVisible()
  await page.getByRole('button',{name:'确认恢复'}).click()
  await expect(page.getByRole('alert')).toContainText('已发生变化')
  const before = await readStore(page,'entries')
  expect(before).toHaveLength(2)
  await page.getByRole('button',{name:'检查完整恢复'}).click()
  // Simulate storage failure after clear() and snapshot writes inside the same transaction.
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function(value, key) {
      if (this.name === 'entries') {
        IDBObjectStore.prototype.add = add
        throw new DOMException('模拟写入失败','QuotaExceededError')
      }
      return add.call(this,value,key)
    }
  })
  await page.getByRole('button',{name:'确认恢复'}).click()
  await expect(page.getByRole('alert')).toContainText('模拟写入失败')
  expect(await readStore(page,'entries')).toEqual(before)
  expect(await readStore(page,'projects')).toEqual(original.projects)
  expect(await readStore(page,'recovery')).toEqual([])
})

test('备份时间、关闭提醒、恢复文件跨来源迁移和空项目删除', async ({page, browser,baseURL}) => {
  await settings(page)
  await load(page,original)
  await page.getByRole('button',{name:'确认合并'}).click()
  await page.getByRole('button',{name:'关闭提醒'}).click()
  await page.getByRole('button',{name:'返回',exact:true}).click()
  const reminder = page.getByRole('switch',{name:/每 30 天/})
  await expect(reminder).not.toBeChecked()
  await reminder.click()
  await expect(reminder).toBeChecked()
  await page.reload()
  await expect(reminder).toBeChecked()
  await reminder.click()
  await expect(reminder).not.toBeChecked()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button',{name:/数据备份/}).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toMatch(/^PlusMinus-Backup-\d{4}-\d{2}-\d{2}-\d{6}\.json$/)
  const file = JSON.parse(await readFile((await download.path())!,'utf8')) as Backup
  expect(file.appVersion).toBe(appVersion)
  await expect(page.getByText('尚无本机下载记录')).toHaveCount(0)
  const second = await browser.newContext({baseURL:baseURL!.replace('127.0.0.1','localhost')})
  try {
    const fresh = await second.newPage()
    await settings(fresh)
    await load(fresh,file)
    await fresh.getByRole('button',{name:'完整恢复',exact:true}).click()
    await fresh.getByRole('button',{name:'检查完整恢复'}).click()
    await fresh.getByRole('button',{name:'确认恢复'}).click()
    await expect(fresh.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
    expect(await readStore(fresh,'entries')).toEqual(file.entries)
    expect(await readStore(fresh,'projects')).toEqual(file.projects)
    await fresh.getByRole('button',{name:'返回',exact:true}).click()
    await fresh.getByRole('button',{name:/项目管理/}).click()
    await fresh.getByRole('button',{name:'验收项目',exact:true}).click()
    await expect(fresh.getByRole('button',{name:'删除空项目'})).toHaveCount(0)
    await fresh.getByRole('button',{name:'返回',exact:true}).click()
    await fresh.getByRole('button',{name:'新建项目',exact:true}).click()
    await fresh.getByLabel('项目名称').fill('空项目')
    await fresh.getByRole('button',{name:'创建项目',exact:true}).click()
    await fresh.getByRole('button',{name:'空项目',exact:true}).click()
    await fresh.getByRole('button',{name:'删除空项目'}).click()
    await fresh.getByRole('button',{name:'确认删除项目'}).click()
    await expect(fresh.getByRole('button',{name:'空项目',exact:true})).toHaveCount(0)
    expect(await readStore(fresh,'entries')).toEqual(file.entries)
  } finally { await second.close() }
})
