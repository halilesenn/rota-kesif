import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { makeProfiles } from './profile.mjs'
import { safeReturnPath } from './src/share.js'

const derive = promisify(scrypt)
const day = 86_400_000
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const digest = (token) => createHash('sha256').update(token).digest('hex')
const randomToken = () => randomBytes(32).toString('hex')
const dummySalt = randomBytes(16)

function cookie(req) {
  return /(?:^|;\s*)rota_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
}

export function initializeAccounts(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL, salt TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0,
      verify_token TEXT, verify_expires INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS users_verify_token ON users(verify_token);
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
    CREATE TABLE IF NOT EXISTS social_identities (
      provider TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
      PRIMARY KEY (provider, subject), UNIQUE (provider, user_id)
    );
  `)
}

export function makeAuth(db, { RequestError, json, readBody, development, governance }) {
  const appOrigin = process.env.ROTA_ORIGIN ? new URL(process.env.ROTA_ORIGIN).origin : null
  const localMail = development && ['127.0.0.1', 'localhost', '::1'].includes(process.env.HOST || '127.0.0.1')
  const secure = appOrigin?.startsWith('https:') || !localMail
  const attempts = new Map()
  let lastSweep = 0

  const profiles = makeProfiles(db, RequestError)
  const getByEmail = db.prepare('SELECT * FROM users WHERE email = ?')
  const getUser = db.prepare('SELECT id, name, email FROM users WHERE id = ?')
  const getSession = db.prepare('SELECT u.id, u.name, u.email, u.verified FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ? AND u.verified = 1')
  const addSession = db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)')
  const removeSession = db.prepare('DELETE FROM sessions WHERE token = ?')
  const cleanSessions = db.prepare('DELETE FROM sessions WHERE expires <= ?')
  const savePending = db.prepare(`
    INSERT INTO users (id, name, email, password, salt, verify_token, verify_expires) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET name = excluded.name, password = excluded.password, salt = excluded.salt,
      verify_token = excluded.verify_token, verify_expires = excluded.verify_expires WHERE users.verified = 0
    RETURNING id
  `)
  const confirm = db.prepare('UPDATE users SET verified = 1, verify_token = NULL, verify_expires = NULL WHERE verify_token = ? AND verify_expires > ? AND verified = 0')
  const changeName = db.prepare('UPDATE users SET name = ? WHERE id = ?')
  const findIdentity = db.prepare('SELECT user_id FROM social_identities WHERE provider = ? AND subject = ?')
  const findConnection = db.prepare('SELECT subject FROM social_identities WHERE provider = ? AND user_id = ?')
  const connections = db.prepare('SELECT provider FROM social_identities WHERE user_id = ? ORDER BY provider')
  const addIdentity = db.prepare('INSERT INTO social_identities (provider, subject, user_id) VALUES (?, ?, ?)')
  const createSocialUser = db.prepare("INSERT INTO users (id, name, email, password, salt, verified) VALUES (?, ?, ?, '', '', 1)")

  function limit(key, quantity, window) {
    const now = Date.now()
    if (now - lastSweep > 60_000) {
      for (const [id, attempt] of attempts) if (attempt.until <= now) attempts.delete(id)
      cleanSessions.run(now)
      lastSweep = now
    }
    const prior = attempts.get(key)
    const current = prior?.until > now ? prior : { count: 0, until: now + window }
    if (current.count >= quantity) throw new RequestError(429, 'Çok fazla deneme yapıldı. Bir süre sonra tekrar dene.')
    current.count++
    attempts.set(key, current)
  }

  function setSession(res, token, age) {
    res.appendHeader('Set-Cookie', `rota_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`)
  }

  function sessionDigest(req) {
    const token = cookie(req)
    return token ? digest(token) : null
  }

  function user(req) {
    const session = sessionDigest(req)
    const account = session && getSession.get(session, Date.now())
    if (!account) return null
    const { role, suspended } = governance.permissions(account)
    return suspended ? null : { id: account.id, name: account.name, ...(role !== 'member' && { role }) }
  }

  function signIn(req, res, id) {
    const current = sessionDigest(req)
    const token = randomToken()
    transaction(() => {
      if (current) removeSession.run(current)
      addSession.run(digest(token), id, Date.now() + 14 * day)
    })
    setSession(res, token, 14 * 86400)
  }

  function validatedName(value) {
    const name = typeof value === 'string' ? value.trim() : ''
    if (name.length < 2 || name.length > 50) throw new RequestError(400, 'Görünen ad 2–50 karakter olmalı.')
    return name
  }

  function transaction(operation) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = operation()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function socialIdentity(identity, linkSession) {
    const { provider, subject, email, name } = identity
    return transaction(() => {
      const linked = findIdentity.get(provider, subject)
      if (linkSession) {
        const active = getSession.get(linkSession, Date.now())
        if (!active || governance.permissions(active).suspended) return { status: 'expired' }
        if (linked?.user_id === active.id) return { status: 'linked' }
        if (linked || findConnection.get(provider, active.id)) return { status: 'connection_exists' }
        addIdentity.run(provider, subject, active.id)
        return { status: 'linked' }
      }
      if (linked) {
        const account = db.prepare('SELECT id, email, verified FROM users WHERE id = ?').get(linked.user_id)
        if (!account?.verified || governance.permissions(account).suspended) return { status: 'suspended' }
        return { status: 'signed_in', id: linked.user_id }
      }
      if (!email) return { status: 'email_required' }
      if (getByEmail.get(email)) return { status: 'existing_account' }
      const id = randomUUID()
      createSocialUser.run(id, name, email)
      addIdentity.run(provider, subject, id)
      return { status: 'new_account', id }
    })
  }

  async function sendVerification(email, token, returnTo) {
    const origin = appOrigin || (localMail ? `http://localhost:${process.env.PORT || 5173}` : null)
    if (!origin) throw new RequestError(503, 'E-posta doğrulaması şu anda kullanılamıyor.')
    const link = new URL(safeReturnPath(returnTo), origin)
    link.hash = `verify=${token}`
    if (!process.env.RESEND_API_KEY || !process.env.ROTA_EMAIL_FROM) {
      if (!localMail) throw new RequestError(503, 'E-posta doğrulaması şu anda kullanılamıyor.')
      console.log(`[Rota doğrulama] ${email}: ${link.href}`)
      return
    }
    if (!appOrigin) throw new RequestError(503, 'E-posta doğrulaması şu anda kullanılamıyor.')
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.ROTA_EMAIL_FROM, to: [email], subject: 'Rota hesabını doğrula',
        text: `Rota hesabını doğrulamak için bu bağlantıyı aç: ${link.href}\n\nBağlantı 24 saat geçerlidir.`,
      }),
    }).catch(() => null)
    if (!response?.ok) {
      console.error('Doğrulama e-postası gönderilemedi.', response?.status || 'bağlantı hatası')
      throw new RequestError(503, 'Doğrulama e-postası gönderilemedi. Biraz sonra tekrar dene.')
    }
  }

  return {
    appOrigin, user, signIn, socialIdentity,
    linkSession(req) { return user(req) ? sessionDigest(req) : null },
    checkOrigin(req) {
      const origin = req.headers.origin
      if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && origin !== (appOrigin || `http://${req.headers.host}`))) {
        throw new RequestError(403, 'İstek bu siteden gönderilmeli.')
      }
    },
    limit,
    async profile(req, res) {
      const account = user(req)
      if (!account) throw new RequestError(401, 'Profilini açmak için giriş yap.')
      if (req.method === 'POST') {
        const body = await readBody(req)
        const name = validatedName(body.name)
        const profile = await profiles.validate(body)
        transaction(() => {
          changeName.run(name, account.id)
          profiles.save(account.id, profile)
        })
      } else if (req.method !== 'GET') {
        throw new RequestError(405, 'Bu işlem desteklenmiyor.')
      }
      return json(res, 200, {
        ...getUser.get(account.id), ...profiles.get(account.id),
        connections: connections.all(account.id).map((item) => item.provider),
      })
    },
    async handle(req, res, action) {
      if (req.method !== 'POST') throw new RequestError(405, 'Bu işlem desteklenmiyor.')
      if (action === 'logout') {
        const token = cookie(req)
        if (token) removeSession.run(digest(token))
        setSession(res, '', 0)
        return json(res, 200, { ok: true })
      }
      const body = await readBody(req)
      limit(`ip:${req.socket.remoteAddress}`, 35, 10 * 60_000)
      if (action === 'verify') {
        if (typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token) || !confirm.run(digest(body.token), Date.now()).changes) {
          throw new RequestError(400, 'Doğrulama bağlantısı geçersiz veya süresi dolmuş.')
        }
        return json(res, 200, { ok: true })
      }
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (email.length > 254 || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) || password.length < 12 || password.length > 128) {
        throw new RequestError(400, 'Geçerli bir e-posta ve 12–128 karakterlik şifre gir.')
      }
      limit(`${action}:${email}`, action === 'register' ? 3 : 8, 15 * 60_000)
      const user = getByEmail.get(email)

      if (action === 'register') {
        const name = validatedName(body.name)
        const profile = await profiles.validate(body)
        const salt = randomBytes(16)
        const hashed = await derive(password, salt, 64, passwordOptions)
        const token = randomToken()
        const result = transaction(() => {
          const pending = savePending.get(randomUUID(), name, email, hashed.toString('hex'), salt.toString('hex'), digest(token), Date.now() + day)
          if (pending) profiles.save(pending.id, profile)
          return pending
        })
        if (result) await sendVerification(email, token, body.returnTo)
        return json(res, 200, { ok: true })
      }
      if (action !== 'login') throw new RequestError(404, 'Sayfa bulunamadı.')
      const stored = user?.password ? Buffer.from(user.password, 'hex') : null
      const key = await derive(password, stored ? Buffer.from(user.salt, 'hex') : dummySalt, 64, passwordOptions)
      if (stored?.length !== key.length || !timingSafeEqual(key, stored)) throw new RequestError(401, 'E-posta veya şifre hatalı.')
      if (!user.verified) throw new RequestError(403, 'Giriş yapmadan önce e-posta adresini doğrula.')
      if (governance.permissions(user).suspended) throw new RequestError(403, 'Hesabın askıya alınmış.')
      signIn(req, res, user.id)
      return json(res, 200, { user: { id: user.id, name: user.name } })
    },
  }
}
