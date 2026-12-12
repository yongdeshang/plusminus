import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import type { Download, Page } from '@playwright/test'
import type { Backup } from '../src/types'

async function openSettings(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  return page.locator('.pm-settings')
}

async function downloadText(download: Download) {
  const file = await download.path()
  if (!file) throw new Error('缺少导出文件')
  return readFile(file, 'utf8')
}

test('项目的创建、重命名、排序、归档与恢复，以及外观持久化', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const settings = await openSettings(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await settings.getByRole('button', { name: /项目管理/ }).click()
  for (const name of ['工作往来', '日常开销']) {
    await settings.getByRole('button', { name: '新建项目' }).click()
    await settings.getByLabel('项目名称').fill(name)
    await settings.getByRole('button', { name: '创建项目' }).click()
  }
  const active = settings.getByRole('region', { name: '使用中' })
  await active.getByRole('button', { name: '日常开销' }).click()
  await settings.getByLabel('项目名称').fill('日常生活')
  await settings.getByRole('button', { name: '保存修改' }).click()
  await settings.getByRole('button', { name: '调整排序' }).click()
  await settings.getByRole('button', { name: '上移 日常生活' }).click()
  await expect(settings.getByRole('button', { name: '上移 日常生活' })).toBeDisabled()
  await settings.getByRole('button', { name: '完成排序' }).click()
  await expect(active.getByRole('button').first()).toHaveText('日常生活')
  await active.getByRole('button', { name: '日常生活' }).click()
  await settings.getByRole('button', { name: '归档项目' }).click()
  const archived = settings.getByRole('region', { name: '已归档' })
  await expect(active.getByRole('button', { name: '日常生活' })).toHaveCount(0)
  await archived.getByRole('button', { name: '日常生活' }).click()
  await settings.getByRole('button', { name: '恢复项目' }).click()
  await expect(active.getByRole('button', { name: '日常生活' })).toBeVisible()
  await settings.getByRole('button', { name: '返回' }).click()
  await settings.getByRole('button', { name: /外观与个性化/ }).click()
  await settings.getByRole('button', { name: '深色' }).click()
  await expect(settings.getByRole('button', { name: '深色' })).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await settings.getByRole('button', { name: /外观与个性化/ }).click()
  await expect(settings.getByRole('button', { name: '深色' })).toHaveAttribute('aria-pressed', 'true')
  await settings.getByRole('button', { name: '跟随系统' }).click()
  await expect(settings.getByRole('button', { name: '跟随系统' })).toHaveAttribute('aria-pressed', 'true')
})

test('恢复文件检查与确认、原数据备份、JSON 和 CSV 文件下载', async ({ page }) => {
  const settings = await openSettings(page)
  await settings.getByRole('button', { name: /项目管理/ }).click()
  await settings.getByRole('button', { name: '新建项目' }).click()
  await settings.getByLabel('项目名称').fill('原账本项目')
  await settings.getByRole('button', { name: '创建项目' }).click()
  await expect(settings.getByRole('button', { name: '原账本项目' })).toBeVisible()
  await settings.getByRole('button', { name: '返回' }).click()
  await settings.getByRole('button', { name: '数据恢复' }).click()

  const picker = settings.getByLabel('选择 JSON 备份文件')
  await picker.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(settings.getByRole('alert')).toBeVisible()
  await expect(settings.getByRole('button', { name: '确认恢复' })).toHaveCount(0)

  const stamp = '2026-02-01T12:00:00.000Z'
  const backup: Backup = {
    format: 'plusminus-ledger', version: 1, exportedAt: stamp,
    projects: [{ id: 'project-a', name: '导入的项目', createdAt: stamp, sortOrder: 0, archived: false }],
    entries: [{ id: 'entry-a', projectId: 'project-a', amountCents: -10801, note: '订阅,含税', occurredAt: stamp, createdAt: stamp, updatedAt: stamp }],
    preferences: { selectedProjectId: 'project-a', theme: 'system' },
  }
  const file = { name: 'ledger.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) }
  await picker.setInputFiles(file)
  await expect(settings.getByText('1 个项目 · 1 笔流水')).toBeVisible()
  await settings.getByRole('button', { name: '取消' }).click()
  await expect(settings.getByRole('button', { name: '确认恢复' })).toHaveCount(0)
  await picker.setInputFiles(file)
  await settings.getByRole('button', { name: '完整恢复', exact: true }).click()
  await settings.getByRole('button', { name: '检查完整恢复' }).click()
  await settings.getByRole('button', { name: '确认恢复' }).click()
  const beforeDownload = page.waitForEvent('download')
  await settings.getByRole('button', { name: /下载原有数据/ }).click()
  const before: Backup = JSON.parse(await downloadText(await beforeDownload))
  expect(before.projects.map(project => project.name)).toEqual(['原账本项目'])
  expect(before.entries).toHaveLength(0)

  await settings.getByRole('button', { name: '返回' }).click()
  const jsonDownload = page.waitForEvent('download')
  await settings.getByRole('button', { name: /数据备份/ }).click()
  const restored: Backup = JSON.parse(await downloadText(await jsonDownload))
  expect(restored.projects).toEqual(backup.projects)
  expect(restored.entries).toEqual(backup.entries)
  expect(restored.preferences).toEqual(backup.preferences)

  const csvDownload = page.waitForEvent('download')
  await settings.getByRole('button', { name: /CSV 导出/ }).click()
  const csv = await downloadText(await csvDownload)
  expect(csv.charCodeAt(0)).toBe(0xfeff)
  expect(csv).toContain('导入的项目')
  expect(csv).toContain('-108.01')
  expect(csv).toContain('"订阅,含税"')
})
