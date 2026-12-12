import { test, expect, type Page } from '@playwright/test'
import { createServer } from 'node:https'
import { createHash, X509Certificate } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, writeFile, unlink, rmdir } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { tmpdir } from 'node:os'

async function filesFor(directory: string, revision?: string) {
  const files = new Map<string, Buffer>()
  for (const entry of await readdir(directory,{recursive:true,withFileTypes:true})) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath,entry.name)
    files.set(relative(directory,path).replaceAll('\\','/'), await readFile(path))
  }
  if (revision) {
    const html = files.get('index.html')!.toString()
    files.set('index.html',Buffer.from(html.replace('<head>', '<head><meta name="test-build" content="'+revision+'">')))
    const assets = [...files].filter(([path])=>path!=='sw.js').map(([path,data])=>({path,integrity:'sha256-'+createHash('sha256').update(data).digest('base64')}))
    const source = await readFile('build/service-worker.js','utf8')
    files.set('sw.js',Buffer.from(source.replace('__BUILD_VERSION__',revision).replace('/* BUILD_ASSETS */ []',JSON.stringify(assets))))
  }
  return files
}

async function httpsPreview(directory: string, revision?: string) {
  const dir = await mkdtemp(join(tmpdir(),'plusminus-https-'))
  const key = join(dir,'key.pem'), cert = join(dir,'cert.pem')
  const config = join(dir,'request.cnf')
  await writeFile(config,'[req]\ndistinguished_name=dn\nprompt=no\nx509_extensions=local\n[dn]\nCN=localhost\n[local]\nsubjectAltName=DNS:localhost,IP:127.0.0.1\n')
  execFileSync('openssl',['req','-config',config,'-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1'],{stdio:'pipe'})
  let files = await filesFor(directory, revision)
  const certificate = await readFile(cert)
  const publicKey = new X509Certificate(certificate).publicKey.export({type:'spki',format:'der'})
  const certificatePin = createHash('sha256').update(publicKey).digest('base64')
  const server = createServer({key:await readFile(key),cert:certificate},(req,res) => {
    const route = new URL(req.url!, 'https://localhost').pathname
    if (route === '/observer') { res.writeHead(200,{'Content-Type':'text/html'}); res.end('<title>Update test</title>'); return }
    const path = route.slice('/plusminus/'.length) || 'index.html'
    const file = route.startsWith('/plusminus/') && files.get(path)
    if (!file) { res.writeHead(404); res.end(); return }
    const types: Record<string,string> = {js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
    res.writeHead(200,{'Content-Type':types[path.split('.').pop()!] || 'application/octet-stream','Cache-Control':'no-cache'})
    res.end(file)
  })
  await Promise.all([unlink(key),unlink(cert),unlink(config)])
  await rmdir(dir)
  await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('缺少测试服务器端口')
  return {
    certificatePin,
    url:'https://127.0.0.1:'+address.port+'/plusminus/',
    update: async () => { files = await filesFor('dist','second') },
    close: () => new Promise<void>(resolve => { server.close(()=>resolve()); server.closeAllConnections() }),
  }
}
async function controlled(page: Page) {
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toContain('/plusminus/sw.js')
}
async function storedLedger(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('plusminus-ledger')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      const stores = ['projects', 'entries', 'settings']
      const tx = db.transaction(stores, 'readonly')
      const records = await Promise.all(stores.map(name => new Promise((resolve, reject) => {
        const request = tx.objectStore(name).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })))
      return { version: db.version, records }
    } finally { db.close() }
  })
}
async function recordProject(page: Page) {
  await page.getByRole('button',{name:'新建项目',exact:true}).click()
  await page.getByLabel('项目名称').fill('临时验收')
  await page.getByRole('button',{name:'创建项目',exact:true}).click()
  await expect(page.getByRole('button',{name:'临时验收',exact:true})).toHaveAttribute('aria-pressed','true')
  const note = page.getByRole('textbox', {name:'备注',exact:true})
  await note.fill('升级前后的同一笔流水')
  await note.press('Tab')
  await page.keyboard.type('59+')
  await expect(page.getByText('已记收入 ¥59.00')).toBeVisible()
}
test('HTTPS 子路径升级：稍后更新、草稿保护、缓存隔离与离线管理项目', async ({playwright},info)=>{
  const host = await httpsPreview('dist','first')
  const browser = await playwright.chromium.launch({...info.project.use.launchOptions,args:['--ignore-certificate-errors-spki-list='+host.certificatePin]})
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(host.url)
    await controlled(page)
    await recordProject(page)
    await page.evaluate(async () => {
      const cache = await caches.open('unrelated-test-app')
      await cache.put('/independent-resource', new Response('retained'))
    })
    await host.update()
    await page.evaluate(async()=> (await navigator.serviceWorker.ready).update())
    await page.getByRole('button',{name:'稍后更新'}).click()
    await expect(page.locator('meta[name="test-build"]')).toHaveAttribute('content','first')
    await page.reload()
    await expect(page.getByRole('button',{name:'立即更新'})).toBeVisible()
    await page.keyboard.type('2')
    await page.getByRole('button',{name:'立即更新'}).click()
    await expect(page.getByText('请先完成当前输入或取消编辑，再更新。')).toBeVisible()
    await page.keyboard.type('-')
    await expect(page.getByText('已记支出 ¥2.00')).toBeVisible()
    const other = await context.newPage()
    await other.goto(host.url)
    await page.getByRole('button',{name:'立即更新'}).click()
    await expect(page.getByText('请先保存并关闭其他加减窗口，再立即更新。')).toBeVisible()
    await other.close()
    await page.getByRole('button',{name:'立即更新'}).click()
    await expect(page.locator('meta[name="test-build"]')).toHaveAttribute('content','second')
    expect(await page.evaluate(()=>caches.keys())).not.toContain('plusminus-shell:'+host.url+':first')
    expect(await page.evaluate(async () => (await caches.match('/independent-resource', {cacheName:'unrelated-test-app'}))?.text())).toBe('retained')
    await context.setOffline(true)
    await page.goto(host.url+'#ledger')
    await page.reload()
    await expect(page.locator('.ledger-net')).toHaveText('¥57.00')
    await page.getByRole('button',{name:'记账',exact:true}).click()
    await page.getByRole('button', { name: '全部流水', exact: true }).click()
    await expect(page).toHaveURL(host.url + '#entries')
    await page.reload()
    const history = page.getByRole('main')
    await expect(history.getByRole('heading', { name: '全部流水', level: 1 })).toBeVisible()
    await history.getByRole('combobox').selectOption({ label: '临时验收' })
    await expect(history.locator('.recent-list button')).toHaveCount(2)
    await expect(history.getByRole('button', { name: /升级前后的同一笔流水/ })).toContainText('+59.00')
    await history.getByRole('button', { name: '返回' }).click()
    await page.getByRole('button',{name:'新建项目',exact:true}).click()
    await page.getByLabel('项目名称').fill('离线项目')
    await page.getByRole('button',{name:'创建项目',exact:true}).click()
    await expect(page.getByRole('button',{name:'离线项目',exact:true})).toBeVisible()
    await context.setOffline(false)
    await page.reload()
    await expect(page.getByRole('button',{name:'离线项目',exact:true})).toBeVisible()
  } finally { await browser.close(); await host.close() }
})

test('保留浏览器资料，退出旧构建并在正式构建中恢复账本', async ({playwright},info)=>{
  const host = await httpsPreview(process.env.PLUSMINUS_PRIOR_DIST || 'dist',process.env.PLUSMINUS_PRIOR_DIST ? undefined : 'prior')
  const directory = info.outputPath('isolated-profile')
  const launch = () => playwright.chromium.launchPersistentContext(directory,{ ...info.project.use.launchOptions,args:['--ignore-certificate-errors-spki-list='+host.certificatePin],headless:true })
  let context = await launch()
  try {
    const page = await context.newPage()
    await page.goto(host.url)
    await controlled(page)
    await recordProject(page)
    const before = await storedLedger(page)
    await context.close()
    await host.update()
    context = await launch()
    const newer = await context.newPage()
    await newer.goto(host.url)
    await newer.evaluate(async()=> (await navigator.serviceWorker.ready).update())
    // Observe activation from outside the app scope so no old client keeps it waiting.
    const observer = await context.newPage()
    await observer.goto(new URL('/observer',host.url).href)
    await expect.poll(() => observer.evaluate(async scope => {
      const reg = await navigator.serviceWorker.getRegistration(scope)
      return Boolean(reg?.waiting) || (await caches.keys()).includes('plusminus-shell:'+scope+':second')
    },host.url)).toBe(true)
    for (const open of context.pages()) if (open !== observer) await open.close()
    await expect.poll(() => observer.evaluate(async scope => {
      const reg = await navigator.serviceWorker.getRegistration(scope)
      const versions = (await caches.keys()).filter(k=>k.startsWith('plusminus-shell:'+scope+':'))
      return reg?.active?.state === 'activated' && !reg.waiting && !reg.installing && versions.length === 1 && versions[0].endsWith(':second')
    },host.url),{timeout:10000}).toBe(true)
    const reopened = await context.newPage()
    await expect(async()=>{
      await reopened.goto(host.url)
      await expect(reopened.locator('meta[name="test-build"]')).toHaveAttribute('content','second',{timeout:600})
    }).toPass({timeout:10000})
    await reopened.getByRole('button',{name:'账本',exact:true}).click()
    await expect(reopened.locator('.ledger-net')).toHaveText('¥59.00')
    await expect(reopened.locator('.project-matrix')).toContainText('临时验收')
    expect(await storedLedger(reopened)).toEqual(before)
  } finally { await context.close(); await host.close() }
})
