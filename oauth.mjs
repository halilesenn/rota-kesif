import { createHash, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from 'jose'
import { safeReturnPath } from './src/share.js'

const duration = 600
const secret = () => randomBytes(32).toString('hex')
const hash = (value) => createHash('sha256').update(value).digest('hex')
const stateShape = /^[a-f0-9]{64}$/
const appleIssuer = 'https://appleid.apple.com'
const providers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    jwks: 'https://www.googleapis.com/oauth2/v3/certs',
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    scope: 'openid email profile',
  },
  apple: {
    authorize: `${appleIssuer}/auth/authorize`,
    token: `${appleIssuer}/auth/token`,
    jwks: `${appleIssuer}/auth/keys`,
    issuer: appleIssuer,
    scope: 'email',
  },
}

async function callbackFields(req, RequestError) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/x-www-form-urlencoded') {
    throw new RequestError(415, 'Apple giriş yanıtı okunamadı.')
  }
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > 16_384) throw new RequestError(413, 'Giriş yanıtı çok büyük.')
    chunks.push(chunk)
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

function identityFromClaims(provider, payload) {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  const domain = email.split('@')[1]
  const trusted = provider === 'apple'
    ? payload.email_verified === true || payload.email_verified === 'true'
    : payload.email_verified === true && (domain === 'gmail.com' || Boolean(payload.hd && payload.hd === domain))
  const candidate = typeof payload.name === 'string' ? payload.name.trim().replace(/\s+/g, ' ').slice(0, 50) : ''
  return {
    provider, subject: payload.sub, name: candidate.length >= 2 ? candidate : 'Rota gezgini',
    email: trusted && email.length <= 254 && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) ? email : null,
  }
}

export function makeOAuth(db, { auth, RequestError, json, readBody }) {
  const origin = auth.appOrigin && new URL(auth.appOrigin)
  const secure = origin?.protocol === 'https:'
  const googleLocal = origin?.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
  const appleHost = secure && origin.hostname.includes('.') && !isIP(origin.hostname)
  const googleId = process.env.ROTA_GOOGLE_CLIENT_ID
  const googleSecret = process.env.ROTA_GOOGLE_CLIENT_SECRET
  const appleId = process.env.ROTA_APPLE_CLIENT_ID
  const appleTeam = process.env.ROTA_APPLE_TEAM_ID
  const appleKeyId = process.env.ROTA_APPLE_KEY_ID
  const applePem = process.env.ROTA_APPLE_PRIVATE_KEY_BASE64
  const enabled = {
    google: Boolean((secure || googleLocal) && googleId && googleSecret),
    apple: Boolean(appleHost && appleId && appleTeam && appleKeyId && applePem),
  }
  const keys = Object.fromEntries(Object.entries(providers).map(([name, config]) =>
    [name, createRemoteJWKSet(new URL(config.jwks), { timeoutDuration: 6000 })]))
  let appleKey

  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_attempts (
      state TEXT PRIMARY KEY, browser TEXT NOT NULL, provider TEXT NOT NULL,
      nonce TEXT NOT NULL, verifier TEXT NOT NULL, return_path TEXT NOT NULL,
      link_session TEXT, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS oauth_attempts_expiry ON oauth_attempts(expires);
  `)
  const expire = db.prepare('DELETE FROM oauth_attempts WHERE expires <= ?')
  const insert = db.prepare('INSERT INTO oauth_attempts VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const take = db.prepare('DELETE FROM oauth_attempts WHERE state = ? AND provider = ? AND browser = ? AND expires > ? RETURNING nonce, verifier, return_path, link_session')

  const callback = (provider) => `/api/auth/${provider}/callback`
  const flowCookie = (provider) => `${secure ? '__Secure-' : ''}rota_${provider}_oauth`
  function setFlowCookie(res, provider, value, age) {
    res.appendHeader('Set-Cookie', `${flowCookie(provider)}=${value}; Path=${callback(provider)}; HttpOnly; SameSite=${provider === 'apple' ? 'None' : 'Lax'}; Max-Age=${age}${secure ? '; Secure' : ''}`)
  }
  function browserToken(req, provider) {
    const prefix = `${flowCookie(provider)}=`
    return req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length)
  }

  function redirect(res, path, status) {
    const target = new URL(safeReturnPath(path), origin || 'http://localhost')
    target.searchParams.set('oauth', status)
    res.writeHead(303, { Location: target.pathname + target.search, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    res.end()
  }

  async function appleClientSecret() {
    appleKey ||= importPKCS8(Buffer.from(applePem, 'base64').toString('utf8'), 'ES256')
    return new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: appleKeyId })
      .setIssuer(appleTeam).setSubject(appleId).setAudience(appleIssuer)
      .setIssuedAt().setExpirationTime('5m').sign(await appleKey)
  }

  async function exchange(provider, code, attempt) {
    const config = providers[provider]
    const clientId = provider === 'google' ? googleId : appleId
    const body = new URLSearchParams({
      grant_type: 'authorization_code', code, client_id: clientId,
      client_secret: provider === 'google' ? googleSecret : await appleClientSecret(),
      redirect_uri: new URL(callback(provider), origin).href,
    })
    if (provider === 'google') body.set('code_verifier', attempt.verifier)
    const response = await fetch(config.token, {
      method: 'POST', body, signal: AbortSignal.timeout(10_000), redirect: 'error',
    })
    if (!response.ok) throw new Error('Provider token exchange failed')
    const data = await response.json()
    if (typeof data.id_token !== 'string' || data.id_token.length > 12_000) throw new Error('Invalid identity token')
    const { payload } = await jwtVerify(data.id_token, keys[provider], {
      issuer: config.issuer, audience: clientId, algorithms: ['RS256'],
      requiredClaims: ['sub', 'iat', 'exp', 'nonce'], maxTokenAge: '10m', clockTolerance: 15,
    })
    if (payload.nonce !== attempt.nonce || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 255 ||
        ((payload.azp !== undefined || Array.isArray(payload.aud) && payload.aud.length > 1) && payload.azp !== clientId)) {
      throw new Error('Invalid token claims')
    }
    return identityFromClaims(provider, payload)
  }

  return {
    enabled,
    async start(req, res, provider) {
      if (req.method !== 'POST') throw new RequestError(405, 'Bu işlem desteklenmiyor.')
      if (!enabled[provider]) throw new RequestError(503, 'Bu giriş yöntemi için sunucu ayarları gerekiyor.')
      const input = await readBody(req)
      const link = input.link === true
      const linkSession = link ? auth.linkSession(req) : null
      if (link && !linkSession) throw new RequestError(401, 'Hesap bağlamak için önce giriş yap.')
      auth.limit(`oauth:${req.socket.remoteAddress}`, 20, 10 * 60_000)
      const state = secret()
      const browser = secret()
      const nonce = secret()
      const verifier = provider === 'google' ? secret() : ''
      expire.run(Date.now())
      insert.run(hash(state), hash(browser), provider, nonce, verifier, link ? '/' : safeReturnPath(input.returnTo), linkSession, Date.now() + duration * 1000)

      const config = providers[provider]
      const url = new URL(config.authorize)
      url.search = new URLSearchParams({
        client_id: provider === 'google' ? googleId : appleId,
        redirect_uri: new URL(callback(provider), origin).href, response_type: 'code',
        scope: config.scope, state, nonce,
      })
      if (provider === 'apple') url.searchParams.set('response_mode', 'form_post')
      else {
        url.searchParams.set('code_challenge_method', 'S256')
        url.searchParams.set('code_challenge', createHash('sha256').update(verifier).digest('base64url'))
        url.searchParams.set('prompt', 'select_account')
      }
      setFlowCookie(res, provider, browser, duration)
      return json(res, 200, { url: url.href })
    },
    async finish(req, res, url, provider) {
      const apple = provider === 'apple'
      if (req.method !== (apple ? 'POST' : 'GET')) throw new RequestError(405, 'Bu işlem desteklenmiyor.')
      if (!enabled[provider]) return redirect(res, '/', 'unavailable')
      const fields = apple ? await callbackFields(req, RequestError) : url.searchParams
      const state = fields.get('state') || ''
      const browser = browserToken(req, provider) || ''
      if (!stateShape.test(state) || !stateShape.test(browser)) return redirect(res, '/', 'expired')
      const attempt = take.get(hash(state), provider, hash(browser), Date.now())
      if (!attempt) return redirect(res, '/', 'expired')
      setFlowCookie(res, provider, '', 0)
      if (fields.has('error')) return redirect(res, attempt.return_path, attempt.link_session ? 'link_cancelled' : 'cancelled')
      const code = fields.get('code')
      if (!code || code.length > 2500) return redirect(res, attempt.return_path, 'failed')
      try {
        const identity = await exchange(provider, code, attempt)
        const result = auth.socialIdentity(identity, attempt.link_session)
        if (result.id) auth.signIn(req, res, result.id)
        return redirect(res, attempt.return_path, result.status)
      } catch {
        return redirect(res, attempt.return_path, attempt.link_session ? 'link_failed' : 'failed')
      }
    },
  }
}
