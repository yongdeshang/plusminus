import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { brandColors, brandFile, brandSvg, brandVariants, installBrand } from '../src/brand/icons.ts'

const output = new URL('../public/', import.meta.url)
await mkdir(new URL('brand/', output), { recursive: true })
for (const variant of brandVariants) {
  await writeFile(new URL(brandFile(variant), output), brandSvg(variant) + '\n')
}

const installedChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync(installedChrome) ? installedChrome : undefined)
const browser = await chromium.launch({ executablePath })
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', output), 'utf8'))
  const pngs = manifest.icons.filter(icon => icon.type === 'image/png')
  pngs.push({ src: 'brand/apple-touch-icon-r2.png', sizes: '180x180', purpose: 'apple' })
  for (const { src, sizes, purpose } of pngs) {
    const size = Number(sizes.split('x')[0])
    await page.setViewportSize({ width: size, height: size })
    const background = purpose === 'apple' ? brandColors[installBrand].base : 'transparent'
    await page.setContent('<style>body{margin:0;background:' + background + '}svg{display:block;width:100vw}</style>' + brandSvg(installBrand, purpose === 'maskable'))
    await writeFile(new URL(src, output), await page.screenshot({ omitBackground: true }))
  }
} finally {
  await browser.close()
}
