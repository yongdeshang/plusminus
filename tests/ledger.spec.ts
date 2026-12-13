import { expect, test, type Page } from '@playwright/test'
import { brandVariants } from '../src/brand/icons'
import type { Backup, Entry } from '../src/types'

test.use({ timezoneId: 'Asia/Shanghai' })

const exportedAt = '2025-10-01T04:00:00.000Z'
function entry(id: string, projectId: string, amountCents: number, note: string, localTime: string): Entry {
  const iso = new Date(localTime + '+08:00').toISOString()
  return { id, projectId, amountCents, note, occurredAt: iso, createdAt: iso, updatedAt: iso }
}

const fixture: Backup = {
  format: 'plusminus-ledger',
  version: 1,
  exportedAt,
  projects: ['订阅服务', '短途旅行'].map((name, i) => ({
    id: String(i), name, createdAt: '2024-12-01T04:00:00.000Z', sortOrder: i, archived: false,
  })),
  entries: [
    entry('one', '0', 14000, '订阅收入', '2025-09-01T00:00:00'),
    entry('two', '0', -10800, '订阅成本', '2025-09-30T23:59:59'),
    entry('three', '1', 2050, '车票退款', '2025-09-15T10:00:00'),
    entry('four', '0', -830, '八月费用', '2025-08-31T23:59:59'),
    entry('five', '1', 500, '上年退款', '2024-12-31T23:59:59'),
  ],
  preferences: { selectedProjectId: '0', theme: 'system' },
}

async function openLedger(page: Page, data = fixture) {
  await page.clock.setFixedTime(new Date('2025-09-15T04:00:00.000Z'))
  await page.goto('/')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('button', { name: '数据恢复' }).click()
  await page.getByLabel('选择 JSON 备份文件').setInputFiles({
    name: '验收账本.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)),
  })
  await page.getByRole('button', { name: '完整恢复', exact: true }).click()
  await page.getByRole('button', { name: '检查完整恢复' }).click()
  await page.getByRole('button', { name: '确认恢复' }).click()
  await expect(page.getByText('数据恢复完成，原有账本已备份')).toBeVisible()
  if (page.viewportSize()!.width <= 768) {
    const back = page.getByRole('button',{name:'返回',exact:true})
    await back.click()
    await back.click()
  }
  await page.getByRole('button', { name: '账本', exact: true }).click()
}

test('记账首页布局与指定日期保存', async ({page},info)=>{
  const data = structuredClone(fixture)
  data.appearance = {brand:'blue',projects:{'0':{icon:'store',color:'#99764e'},'1':{icon:'plane',color:'#547f7c'}}}
  await openLedger(page,data)
  await page.getByRole('button',{name:'记账',exact:true}).click()
  const reminder = page.getByRole('button',{name:'关闭提醒'})
  if(await reminder.isVisible()) await reminder.click()
  await page.keyboard.type('128.50')
  for(const [width,height] of [[1024,768],[1280,720],[1280,840],[1366,768],[1440,900],[1920,1080],[320,568],[375,812],[390,844],[430,932]]){
    await page.setViewportSize({width,height})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
    if(width>768) expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBe(height)
    if(height===720 || width===1440) await page.screenshot({path:info.outputPath('entry-'+width+'.png'),animations:'disabled'})
    if(width===390){
      await page.setViewportSize({width,height:await page.evaluate(()=>document.documentElement.scrollHeight)})
      await page.screenshot({path:info.outputPath('entry-mobile.png')})
    }
  }
  await page.setViewportSize({width:1280,height:720})
  await page.getByLabel('记账日期').fill('2025-09-14')
  await page.getByLabel('备注',{exact:true}).fill('补记支出')
  await page.getByRole('button',{name:'支出',exact:true}).click()
  await expect(page.getByLabel('记账日期')).toHaveValue('2025-09-15')
  await page.reload()
  await page.getByRole('button',{name:'全部流水'}).click()
  const row = page.getByRole('button',{name:/补记支出/})
  await expect(row).toContainText('−128.50')
  await row.click()
  await expect(page.getByLabel('日期与时间')).toHaveValue('2025-09-14T12:00')
  await page.getByRole('button',{name:'关闭弹窗'}).click()
  for(const name of ['日常生活','家庭收支','读书学习','工作收入','周末采购','城市通勤','跨城市旅行交通与住宿费用']){
    data.projects.push({...data.projects[0],name,id:name,sortOrder:data.projects.length})
  }
  await openLedger(page,data)
  await page.getByRole('button',{name:'记账',exact:true}).click()
  if(await reminder.isVisible()) await reminder.click()
  await page.screenshot({path:info.outputPath('entry-many.png'),fullPage:true})
  for (const [width,height] of [[375,667],[393,852],[440,956],[360,800],[412,915]]) {
    await page.setViewportSize({width,height})
    const strip = page.locator('.project-options')
    expect(await strip.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true)
    await expect(page.locator('.recent-list button:visible')).toHaveCount(3)
    const bounds = await page.evaluate(()=>{
      const nav = document.querySelector('.main-nav')!.getBoundingClientRect()
      const keys = [...document.querySelectorAll('.key-grid button')].map(el=>el.getBoundingClientRect())
      return {wide:document.documentElement.scrollWidth,top:nav.top,
        bottom:document.querySelector('.operation-grid')!.getBoundingClientRect().bottom,
        uniform:keys.every(k=>k.height>=48 && k.height===keys[0].height && Math.abs(k.width-keys[0].width)<1)}
    })
    expect(bounds.wide).toBe(width)
    expect(bounds.uniform).toBe(true)
    expect(bounds.bottom).toBeLessThanOrEqual(bounds.top)
    await page.screenshot({path:info.outputPath('phone-'+width+'.png')})
    if(width===440){
      await page.setViewportSize({width,height:await page.evaluate(()=>document.documentElement.scrollHeight)})
      await page.screenshot({path:info.outputPath('phone-full.png')})
    }
  }
})

test.describe('手机记账页自然滚动',()=>{
  test.use({isMobile:true,hasTouch:true,deviceScaleFactor:3})
  test('滚轮和触摸均能往返，末笔完整露出',async({page,context},info)=>{
    await openLedger(page)
    await page.getByRole('button',{name:'记账',exact:true}).click()
    const reminder = page.getByRole('button',{name:'关闭提醒'})
    if(await reminder.isVisible()) await reminder.click()
    const cdp = await context.newCDPSession(page)
    const area = page.locator('.page-scroll')
    const position = () => area.evaluate(el=>el.scrollTop)
    for(const [width,height] of [[440,956],[393,852],[375,667]]){
      await page.setViewportSize({width,height})
      const max = await area.evaluate(el=>el.scrollHeight-el.clientHeight)
      if (height <= 852) expect(max).toBeGreaterThan(0)
      const nav = page.getByRole('navigation')
      const before = await nav.boundingBox()
      expect(before!.y+before!.height).toBeCloseTo(height,0)
      await page.mouse.move(width/2,height/2)
      await page.mouse.wheel(0,800)
      await expect.poll(position).toBe(max)
      const last = page.locator('.recent-list button:visible').last()
      const rect = await last.boundingBox()
      expect(rect!.y+rect!.height).toBeLessThanOrEqual(before!.y)
      expect(await nav.boundingBox()).toEqual(before)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
      console.log(width,height,max,before!.y-rect!.y-rect!.height)
      await page.screenshot({path:info.outputPath('bottom-'+width+'.png')})
      await page.mouse.wheel(0,-800)
      await expect.poll(position).toBe(0)
      for(const direction of [1,-1]){
        const start = direction===1 ? height-100 : 100
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:160,y:start}]})
        for(let step=1;step<=10;step++){
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:160,y:start-direction*step*40}]})
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        await expect.poll(position).toBe(direction===1 ? max : 0)
        expect(await nav.boundingBox()).toEqual(before)
      }
    }
  })
})

test('账本矩阵可用高度及卡片完整性', async ({page},info)=>{
  for (const count of [0,1,2,3,4,5,12]) {
    const data = structuredClone(fixture)
    data.preferences.selectedProjectId = count ? "0" : null
    data.projects = Array.from({length:count},(_,i)=>({...fixture.projects[0],id:String(i),sortOrder:i,
      name:['订阅服务','短途旅行','读书学习','日常生活','家庭收支'][i] ?? '项目 '+i}))
    data.preferences.wealth = {target:1000000,initial:250000,start:'2024-01-01',enabled:true,hidden:false}
    data.appearance = {brand:'blue',projects:{}}
    data.entries = []
    for (const project of data.projects) {
      const i = project.sortOrder
      data.appearance.projects[project.id] = {icon: (['store','plane','book','coffee','house'] as const)[i%5],color:'#516d87'}
      data.entries.push(entry('in'+i,project.id,[180000,32000,55000,0][i%4] || 10000,'收入','2025-09-10T12:00:00'),
        entry('out'+i,project.id,-[48000,96500,55000,33500][i%4],'支出','2025-09-11T12:00:00'))
    }
    await openLedger(page,data)
    const close = page.getByRole('button',{name:'关闭提醒'})
    if(await close.isVisible()) await close.click()
    const matrix = page.locator('.project-matrix')
    for(const [width,height] of [[1024,768],[1280,720],[1280,840],[1366,768],[1440,900],[1920,1080],[320,568],[375,812],[390,844],[430,932]]) {
      await page.setViewportSize({width,height})
      const layout = await matrix.evaluate(el=>{
        const bounds = [...document.querySelectorAll('.ledger-page>section')].map(section=>section.getBoundingClientRect())
        return {bounds,overflow:el.scrollHeight-el.clientHeight,wide:document.documentElement.scrollWidth,
          fits:[...el.children].every(card=>card.clientHeight>=card.scrollHeight && card.clientWidth>=card.scrollWidth)}
      })
      const [left,right] = layout.bounds
      expect(layout.wide).toBe(width)
      expect(layout.fits).toBe(true)
      expect(left.width).toEqual(right.width)
      expect(right.top).toBeGreaterThan(left.bottom)
      expect(layout.overflow).toBe(0)
      await expect(matrix.locator('a')).toHaveCount(count)
      if (width>=1280 && count===2) {
        const metrics = await page.evaluate(()=>{
          const root = document.scrollingElement!
          const sizes = ['.masthead','.wealth','.wealth-main','.wealth-stages','.cash-analysis','.balance-card'].map(selector=>
            Math.round(document.querySelector(selector)!.getBoundingClientRect().height))
          const overflow = [...document.querySelectorAll('.ledger-page section,.balance-card,.project-matrix,.wealth-main')].some(el=>
            el.scrollHeight>el.clientHeight+1 || el.scrollWidth>el.clientWidth+1)
          return {viewport:[innerWidth,innerHeight],scroll:root.scrollHeight,client:root.clientHeight,sizes,overflow}
        })
        console.log(metrics.viewport,metrics.scroll,metrics.client,metrics.sizes,metrics.overflow)
        expect(metrics.viewport).toEqual([width,height])
        expect(metrics.scroll).toBe(metrics.client)
        expect(metrics.overflow).toBe(false)
        expect(right.bottom).toBeLessThanOrEqual(height)
        await page.screenshot({path:info.outputPath('desktop-'+width+'-'+height+'.png')})
      }
      if (width<=430) expect(await matrix.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1)
      if(width===1440 && [2,4,12].includes(count)){
        await page.evaluate(()=>window.scrollTo(0,0))
        await page.screenshot({path:info.outputPath('layout-'+count+'.png'),fullPage:true})
      }
      if(width===390 && count===4) {
        await page.setViewportSize({width,height:await page.evaluate(()=>document.documentElement.scrollHeight)})
        await page.screenshot({path:info.outputPath('layout-mobile.png')})
      }
    }
  }
})

test('矩阵排序、共同比例、日期继承与返回位置', async ({page},info)=>{
  for (const count of [2,4,5,14]) {
    const data = structuredClone(fixture)
    while (data.projects.length < count) {
      const i = data.projects.length
      data.projects.push({...data.projects[0], id:String(i),name:['读书学习','日常生活','家庭收支'][i-2] ?? '项目 '+i,sortOrder:i})
    }
    data.appearance = {brand:'black',projects:{
      '0':{icon:'store',color:'#99764e'},'1':{icon:'plane',color:'#547f7c'},'2':{icon:'book',color:'#826b88'},
      '3':{icon:'coffee',color:'#6f8067'},'4':{icon:'house',color:'#ad665e'},
    }}
    for (const id of Object.keys(data.appearance.projects)) {
      if (!data.projects.some(project => project.id === id)) delete data.appearance.projects[id]
    }
    if(count >= 4) data.entries.push(entry('books-in','2',4800,'二手书转让','2025-09-04T12:00:00'),
      entry('books-out','2',-4800,'购书','2025-09-03T12:00:00'))
    data.projects[1].archived = true
    data.preferences.wealth = {target:100000,initial:0,start:'2024-01-01',enabled:true,hidden:false}
    await openLedger(page,data)
    const reminder = page.getByRole('button',{name:'关闭提醒'})
    if (await reminder.isVisible()) await reminder.click()
    const cards = page.locator('.balance-card')
    await expect(cards).toHaveCount(count)
    for (const order of ['net','expense','income','default']) {
      await page.getByLabel('项目排序').selectOption(order)
      await expect(cards.first()).toContainText('订阅服务')
      await expect(page.locator('.ledger-net')).toHaveText('¥52.50')
    }
    const bar = cards.first().locator('.balance-out')
    expect(await bar.evaluate(el=>parseFloat(el.style.width))).toBeCloseTo(50*108/140)
    await expect(cards.first().locator('.balance-in')).toHaveAttribute('style',/50%/)
    if (count === 4) {
      for (const theme of ['light','dark'] as const) {
        await page.emulateMedia({colorScheme:theme})
        await expect(page.locator('html')).toHaveAttribute('data-theme',theme)
        await expect(cards.first().locator('.balance-in')).toBeVisible()
      }
    }
    if (count === 5) {
      for (const [width,height] of [[1024,768],[1280,720],[1440,900],[1920,1080],[320,568],[375,812],[390,844],[430,932]]) {
        await page.setViewportSize({width,height})
        expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
        if(width===1440 || width===390) await page.screenshot({path:info.outputPath('projects-'+width+'.png'),fullPage:width===390})
        if(width===1440) await page.locator('.project-matrix').screenshot({path:info.outputPath('matrix.png')})
      }
    }
    if(count === 14) {
      await page.setViewportSize({width:1440,height:900})
      await page.getByLabel('项目排序').selectOption('expense')
      await page.setViewportSize({width:1280,height:720})
      await cards.last().scrollIntoViewIfNeeded()
      const offset = await page.evaluate(()=>window.scrollY)
      expect(offset).toBeGreaterThan(0)
      await page.screenshot({path:info.outputPath('scrolled.png')})
      await cards.last().click()
      await page.getByRole('button',{name:'返回',exact:true}).click()
      await expect(page.getByLabel('项目排序')).toHaveValue('expense')
      await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(offset)
      await cards.first().click()
      await expect(page.getByLabel('筛选流水项目')).toHaveValue('0')
      await expect(page.getByText('共 2 笔流水')).toBeVisible()
      await page.screenshot({path:info.outputPath('filtered.png')})
      await page.getByRole('button',{name:'清除日期筛选'}).click()
      await expect(page.getByText('共 3 笔流水')).toBeVisible()
    }
  }
})

test('各品牌和深浅外观下混合收支使用一致尺度，排序只改变排列',async({page})=>{
  const data = structuredClone(fixture)
  data.projects.push({...data.projects[0],id:'2',name:'平衡',sortOrder:2},{...data.projects[0],id:'3',name:'空项目',sortOrder:3})
  data.entries = [
    entry('a','0',10000,'收入','2025-09-01T12:00:00'),entry('b','0',-16000,'成本','2025-09-01T12:00:00'),
    entry('c','1',1,'小额','2025-09-02T12:00:00'),entry('d','2',30000,'收入','2025-09-03T12:00:00'),
    entry('e','2',-30000,'支出','2025-09-03T12:00:00'),
  ]
  for(const brand of brandVariants){
    data.appearance = {brand,projects:{}}
    await openLedger(page,data)
    const titles = page.locator('.balance-title b')
    for(const [order,ids] of Object.entries({default:[0,1,2,3],net:[1,2,3,0],income:[2,0,1,3],expense:[2,0,1,3]})){
      await page.getByLabel('项目排序').selectOption(order)
      await expect(titles).toHaveText(ids.map(i=>data.projects[i].name))
      await expect(page.locator('.ledger-net')).toHaveText('−¥59.99')
    }
    const tiny = page.getByRole('link',{name:/短途旅行/})
    await expect(tiny).toContainText('+¥0.01')
    expect(await tiny.locator('.balance-in').evaluate(el=>parseFloat(el.style.width))).toBeCloseTo(50/30000,6)
    await expect(page.getByRole('link',{name:/空项目/}).locator('.balance-track i')).toHaveCount(0)
    for(const theme of ['dark','light'] as const){
      await page.emulateMedia({colorScheme:theme})
      await expect(page.locator('html')).toHaveAttribute('data-theme',theme)
      await expect(tiny.locator('.balance-in')).toBeAttached()
    }
  }
})

test('本地日期筛选含起止当天，收支统计同步切换', async ({ page }) => {
  await openLedger(page)
  const net = page.locator('.ledger-net')
  await expect(net).toHaveText('¥52.50')
  await page.getByLabel('时间筛选').selectOption('lastMonth')
  await expect(net).toHaveText('−¥8.30')
  await page.getByLabel('时间筛选').selectOption('year')
  await expect(net).toHaveText('¥44.20')
  await page.getByLabel('时间筛选').selectOption('all')
  await expect(net).toHaveText('¥49.20')
  await page.getByLabel('时间筛选').selectOption('custom')
  await page.getByLabel('开始日期').fill('2025-09-30')
  await page.getByLabel('结束日期').fill('2025-09-30')
  await page.getByRole('button', { name: '应用筛选' }).click()
  await expect(net).toHaveText('−¥108.00')
})

test('全部流水按本地日期分组，筛选跟随项目 ID，返回保留记账草稿', async ({ page, context }) => {
  const data = structuredClone(fixture)
  data.projects[1].archived = true
  data.projects.push({ ...data.projects[0], id: 'empty', name: '新项目', sortOrder: 2 })
  const morning = entry('morning', '0', 600, '清晨收入', '2025-09-30T07:59:00')
  const later = '2025-09-30T01:00:00.000Z'
  data.entries.push(morning,
    { ...morning, id: 'morning-z', note: '同刻第二笔' },
    { ...morning, id: 'backfilled', note: '同刻后补', createdAt: later, updatedAt: later })
  await openLedger(page, data)
  await page.getByRole('button', { name: '记账', exact: true }).click()
  await expect(page.locator('.recent-list button')).toHaveCount(5)
  await page.keyboard.type('72.83')
  await page.getByLabel('备注', { exact: true }).fill('尚未提交的差旅费')
  await page.getByRole('button', { name: '全部流水' }).click()
  await expect(page).toHaveURL(/#entries$/)
  await expect(page.getByRole('heading', { name: '全部流水', level: 1 })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const main = page.getByRole('main')
  const filter = main.getByRole('combobox')
  const rows = main.locator('.recent-list button')
  await expect(filter.locator('option:checked')).toHaveText('全部项目')
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    '2025年9月30日', '2025年9月15日', '2025年9月1日', '2025年8月31日', '2024年12月31日',
  ])
  await expect(rows).toHaveCount(8)
  await expect(rows).toContainText(['订阅成本', '同刻后补', '同刻第二笔', '清晨收入', '车票退款', '订阅收入', '八月费用', '上年退款'])
  await expect(main.getByText('共 8 笔流水')).toBeVisible()
  await filter.selectOption('empty')
  await expect(rows).toHaveCount(0)
  await expect(main.getByText('共 0 笔流水')).toBeVisible()
  await expect(main.getByText('暂无流水记录')).toBeVisible()
  await filter.selectOption('1')
  await expect(rows).toHaveCount(2)
  await expect(rows).toContainText(['车票退款', '上年退款'])
  await expect(main.getByText('共 2 笔流水')).toBeVisible()

  const manager = await context.newPage()
  await manager.goto('/#projects')
  await manager.getByRole('button', { name: '短途旅行', exact: true }).click()
  await manager.getByLabel('项目名称').fill('已结束的差旅')
  await manager.getByRole('button', { name: '保存修改' }).click()
  await expect(filter).toHaveValue('1')
  await expect(filter.locator('option:checked')).toContainText('已结束的差旅')
  await expect(rows).toContainText(['已结束的差旅', '已结束的差旅'])
  await manager.close()
  await main.getByRole('heading', { level: 1 }).click()
  await page.keyboard.type('9+')
  await main.getByRole('button', { name: '返回', exact: true }).click()
  await expect(page.getByRole('heading', { name: '记账' })).toBeVisible()
  await expect(page.getByRole('button', { name: '订阅服务', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('输入金额')).toHaveText('72.83')
  await expect(page.getByLabel('备注', { exact: true })).toHaveValue('尚未提交的差旅费')
})

test('编辑金额、方向、项目、日期、备注及删除后立即更新项目明细', async ({ page }) => {
  const data = structuredClone(fixture)
  data.preferences.wealth = { target: 100000, start: '2024-12-01', initial: 0, enabled: true, hidden: false }
  await openLedger(page, data)
  const net = page.locator('.ledger-net')
  await expect(net).toHaveText('¥52.50')
  await expect(page.locator('.ledger-subtotals dd')).toHaveText(['¥160.50', '¥108.00'])
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.getByRole('button',{name:'全部流水'}).click()
  await page.getByRole('combobox').selectOption('0')
  await page.getByRole('button', { name: /订阅成本/ }).click()
  const editor = page.getByRole('dialog')
  await editor.getByRole('button', { name: '收入', exact: true }).click()
  await editor.getByLabel('金额（元）').fill('88.25')
  await editor.getByLabel('所属项目').selectOption('1')
  await editor.getByLabel('日期与时间').fill('2025-08-10T18:00')
  await editor.getByLabel('备注').fill('改签退款')
  await editor.getByRole('button', { name: '保存修改' }).click()
  await expect(page.getByRole('button', { name: /订阅成本/ })).toHaveCount(0)
  await expect(page.getByText('共 2 笔流水')).toBeVisible()
  await page.getByRole('combobox').selectOption('1')
  await expect(page.getByRole('button', { name: /改签退款/ })).toContainText('+88.25')
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(page.locator('.wealth-total strong')).toHaveText('¥245.45')
  await expect(page.getByRole('link',{name:/订阅服务/})).toContainText('+¥140.00')
  await expect(net).toHaveText('¥160.50')
  await page.getByLabel('时间筛选').selectOption('lastMonth')
  await expect(net).toHaveText('¥79.95')
  await expect(page.getByRole('link',{name:/短途旅行/})).toContainText('+¥88.25')
  await page.getByRole('button',{name:'记账',exact:true}).click()
  await page.getByRole('button',{name:'全部流水'}).click()
  await page.getByRole('button', { name: /改签退款/ }).click()
  await editor.getByRole('button', { name: '删除流水' }).click()
  await expect(page.getByRole('heading', { name: '删除这笔流水？' })).toBeVisible()
  await editor.getByRole('button', { name: '取消' }).click()
  await expect(editor.getByLabel('备注')).toHaveValue('改签退款')
  await editor.getByRole('button', { name: '删除流水' }).click()
  await editor.getByRole('button', { name: '确认删除' }).click()
  await expect(page.getByRole('button', { name: /改签退款/ })).toHaveCount(0)
  await expect(page.getByText('共 4 笔流水')).toBeVisible()
  await page.getByRole('button',{name:'账本',exact:true}).click()
  await expect(page.locator('.wealth-total strong')).toHaveText('¥157.20')
  await page.getByLabel('时间筛选').selectOption('lastMonth')
  await expect(page.getByRole('link',{name:/短途旅行/})).toContainText('¥0.00')
  await expect(net).toHaveText('−¥8.30')
})
