import { preview } from 'vite'

export default async function startPreview() {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
  const address = server.httpServer.address()
  if (!address || typeof address === 'string') {
    await server.close()
    throw new Error('无法启动端到端测试的生产预览')
  }
  process.env.PLAYWRIGHT_TEST_BASE_URL = 'http://127.0.0.1:' + address.port
  return () => server.close()
}
