import { createServer as createVite } from 'vite'
import { resolve } from 'node:path'
import { makeServer } from './server.mjs'

const port = Number(process.env.PORT || 5173)
let vite
const server = await makeServer((req, res) => vite.middlewares(req, res))
vite = await createVite({
  cacheDir: process.env.ROTA_VITE_CACHE ? resolve(process.env.ROTA_VITE_CACHE) : undefined,
  server: { middlewareMode: true, hmr: { server } },
  appType: 'spa',
})
server.listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log(`Rota: http://localhost:${port}`)
})
