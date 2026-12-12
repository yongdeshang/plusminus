import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'

// Build a content-addressed manifest from the actual output, including public assets.
export function offlineApp(): Plugin {
  return {
    name: 'plusminus-offline',
    apply: 'build',
    enforce: 'post',
    async writeBundle(options) {
      if (!options.dir) throw new Error('离线构建需要输出目录')
      const directory = options.dir
      const output = await readdir(directory, { recursive: true, withFileTypes: true })
      const files = output.filter(item => item.isFile()).map(item =>
        relative(directory, join(item.parentPath, item.name)).split(sep).join('/'),
      ).filter(file => file !== 'sw.js' && !file.endsWith('.map')).sort()
      const assets = await Promise.all(files.map(async path => {
        const content = await readFile(join(directory, path))
        return { path, integrity: 'sha256-' + createHash('sha256').update(content).digest('base64') }
      }))
      const template = await readFile(new URL('./service-worker.js', import.meta.url), 'utf8')
      const manifest = JSON.stringify(assets)
      const version = createHash('sha256').update(template).update(manifest).digest('hex').slice(0, 20)
      const worker = template.replace('__BUILD_VERSION__', version).replace('/* BUILD_ASSETS */ []', manifest)
      await writeFile(join(directory, 'sw.js'), worker)
    },
  }
}
