import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { makeAuth } from './auth.mjs'
import { makeOAuth } from './oauth.mjs'
import { makeCommunity } from './community.mjs'
import { regionOptions } from './regions.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const dist = resolve(root, 'dist')
const databaseFile = resolve(process.env.ROTA_DB || resolve(root, 'data', 'places.sqlite'))
const maxImageBytes = 1_250_000
const maxBodyBytes = Math.ceil(maxImageBytes / 3) * 4 + 10_000
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
}

class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, 'Veri biçimi desteklenmiyor.')
  }
  if (Number(req.headers['content-length']) > maxBodyBytes) {
    throw new RequestError(413, 'Fotoğraf çok büyük.')
  }
  const chunks = []
  let length = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length
    if (length > maxBodyBytes) throw new RequestError(413, 'Fotoğraf çok büyük.')
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {
    throw new RequestError(400, 'Gönderilen veri okunamadı.')
  }
  throw new RequestError(400, 'Gönderilen veri okunamadı.')
}

function readText(body, key, max, label) {
  const value = typeof body[key] === 'string' ? body[key].trim() : ''
  if (!value || value.length > max) throw new RequestError(400, `${label} 1–${max} karakter olmalı.`)
  return value
}

function readImage(value) {
  const encoded = typeof value === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (!encoded) throw new RequestError(400, 'Bir fotoğraf ekle.')
  const bytes = Buffer.from(encoded[1], 'base64')
  if (bytes.length > maxImageBytes) throw new RequestError(413, 'Fotoğraf çok büyük.')
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
    throw new RequestError(400, 'Fotoğraf okunamadı.')
  }
  return bytes
}

export async function makeServer(frontend) {
  await mkdir(dirname(databaseFile), { recursive: true })
  const db = new DatabaseSync(databaseFile)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS places (
      id TEXT PRIMARY KEY, route_id TEXT NOT NULL, category TEXT NOT NULL,
      name TEXT NOT NULL, location TEXT NOT NULL, description TEXT NOT NULL,
      photo BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `)
  const auth = makeAuth(db, { RequestError, json, readBody, development: Boolean(frontend) })
  const oauth = makeOAuth(db, { auth, RequestError, json, readBody })
  const community = makeCommunity(db, { RequestError, json, readBody, readText, readImage, auth })

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      const { pathname } = url
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
      if (!frontend) res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
      if (pathname.startsWith('/api/')) {
        const social = /^\/api\/auth\/(google|apple)\/(start|callback)$/.exec(pathname)
        if (social?.[2] === 'callback') return await oauth.finish(req, res, url, social[1])
        if (req.method === 'POST') auth.checkOrigin(req)
        if (social) return await oauth.start(req, res, social[1])
        if (req.method === 'GET' && pathname === '/api/auth/providers') return json(res, 200, oauth.enabled)
        if (pathname === '/api/auth/profile') return await auth.profile(req, res)
        if (req.method === 'GET' && pathname === '/api/regions') return json(res, 200, await regionOptions(url))
        const account = /^\/api\/auth\/(register|login|verify|logout)$/.exec(pathname)
        if (account) return await auth.handle(req, res, account[1])
        return await community(req, res, pathname)
      }
      if (frontend) return frontend(req, res)
      if (!['GET', 'HEAD'].includes(req.method)) throw new RequestError(405, 'Bu işlem desteklenmiyor.')
      let path
      try {
        path = resolve(dist, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`)
      } catch {
        throw new RequestError(400, 'Geçersiz adres.')
      }
      if (!path.startsWith(dist + sep) || !mimeTypes[extname(path)]) throw new RequestError(404, 'Sayfa bulunamadı.')
      const file = await stat(path).catch(() => null)
      if (!file?.isFile()) throw new RequestError(404, 'Sayfa bulunamadı.')
      res.writeHead(200, { 'Content-Type': mimeTypes[extname(path)], 'Content-Length': file.size })
      if (req.method === 'HEAD') return res.end()
      const stream = createReadStream(path)
      stream.on('error', () => res.destroy())
      res.on('close', () => stream.destroy())
      stream.pipe(res)
    } catch (error) {
      if (!error.status) console.error(error)
      if (!res.headersSent && !res.destroyed) {
        json(res, error.status || 500, { error: error.status ? error.message : 'İşlem şu anda tamamlanamadı.' })
      }
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173)
  const server = await makeServer()
  server.listen(port, process.env.HOST || '127.0.0.1', () => {
    console.log(`Rota: http://localhost:${port}`)
  })
}
