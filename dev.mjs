import { createServer as createVite } from 'vite'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { makeServer } from './server.mjs'
import { renderDocument } from './seo.mjs'

const port = Number(process.env.PORT || 5173)
let vite
const server = await makeServer((req, res) => vite.middlewares(req, res), async (page, url) => {
  const [template, { render }] = await Promise.all([
    readFile(new URL('./index.html', import.meta.url), 'utf8'), vite.ssrLoadModule('/src/entry-server.jsx'),
  ])
  const html = renderDocument(template, page, render(page.data))
  return vite.transformIndexHtml(url.pathname + url.search, html)
})
vite = await createVite({
  cacheDir: process.env.ROTA_VITE_CACHE ? resolve(process.env.ROTA_VITE_CACHE) : undefined,
  server: { middlewareMode: true, hmr: { server } },
  appType: 'custom',
})
server.listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log(`Rota: http://localhost:${port}`)
})
