import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { exportJWK, exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { safeReturnPath, socialLinks } from '../src/share.js'

test('profile privacy and Google and Apple account flows', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'rota-auth-'))
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const appleKey = await generateKeyPair('ES256', { extractable: true })
  const jwk = { ...await exportJWK(publicKey), kid: 'test-issuer', alg: 'RS256', use: 'sig' }
  const origin = 'https://rota.example.test'
  const env = {
    ROTA_DB: join(directory, 'auth.sqlite'), HOST: '127.0.0.1', ROTA_ORIGIN: origin,
    ROTA_GOOGLE_CLIENT_ID: 'test-google-client', ROTA_GOOGLE_CLIENT_SECRET: 'test-provider-secret',
    ROTA_APPLE_CLIENT_ID: 'example.rota.web', ROTA_APPLE_TEAM_ID: 'EXAMPLETEAM', ROTA_APPLE_KEY_ID: 'EXAMPLEKEY',
    ROTA_APPLE_PRIVATE_KEY_BASE64: Buffer.from(await exportPKCS8(appleKey.privateKey)).toString('base64'),
    RESEND_API_KEY: '', ROTA_EMAIL_FROM: '',
  }
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.after(async () => {
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(directory, { recursive: true, force: true })
  })

  const actualFetch = globalThis.fetch
  const grants = new Map()
  let exchanged = 0
  let verification
  t.mock.method(console, 'log', (message) => {
    if (typeof message === 'string' && message.startsWith('[Rota doğrulama]')) verification = new URL(message.split(' ').at(-1))
  })
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.href === 'https://www.googleapis.com/oauth2/v3/certs' || url.href === 'https://appleid.apple.com/auth/keys') return Response.json({ keys: [jwk] })
    if (url.href !== 'https://oauth2.googleapis.com/token' && url.href !== 'https://appleid.apple.com/auth/token') return actualFetch(input, init)
    const fields = new URLSearchParams(init.body)
    const grant = grants.get(fields.get('code'))
    assert(grant)
    exchanged++
    const isApple = grant.provider === 'apple'
    const issuer = isApple ? 'https://appleid.apple.com' : 'https://accounts.google.com'
    const audience = isApple ? env.ROTA_APPLE_CLIENT_ID : env.ROTA_GOOGLE_CLIENT_ID
    assert.equal(fields.get('redirect_uri'), `${origin}/api/auth/${grant.provider}/callback`)
    assert.equal(fields.get('client_id'), audience)
    if (isApple) {
      const { protectedHeader } = await jwtVerify(fields.get('client_secret'), appleKey.publicKey, {
        issuer: env.ROTA_APPLE_TEAM_ID, subject: audience, audience: issuer, algorithms: ['ES256'],
      })
      assert.equal(protectedHeader.kid, env.ROTA_APPLE_KEY_ID)
    } else {
      assert.equal(fields.get('client_secret'), env.ROTA_GOOGLE_CLIENT_SECRET)
      assert.equal(createHash('sha256').update(fields.get('code_verifier')).digest('base64url'), grant.challenge)
    }
    const idToken = await new SignJWT({ email: grant.email, email_verified: isApple ? 'true' : true, nonce: grant.nonce })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-issuer' }).setSubject(grant.subject)
      .setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime('5m').sign(privateKey)
    return Response.json({ id_token: idToken })
  })

  const { makeServer } = await import('../server.mjs')
  const server = await makeServer((_req, res) => res.end())
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (path, { data, cookie, headers = {} } = {}) => actualFetch(base + path, {
    ...(data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }),
    headers: { ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { cookie } : {}), ...headers },
    redirect: 'manual',
  })
  const post = (path, data, cookie) => request(`/api/auth/${path}`, { data, cookie })
  const cookieFor = (result, prefix) => result.headers.getSetCookie().find((item) => item.startsWith(prefix))?.split(';')[0]
  const status = (result) => new URL(result.headers.get('location'), origin).searchParams.get('oauth')

  async function begin(provider, { cookie, link = false, returnTo = '/?rota=kapadokya' } = {}) {
    const result = await post(`${provider}/start`, { link, returnTo }, cookie)
    assert.equal(result.status, 200)
    const flow = cookieFor(result, `__Secure-rota_${provider}_oauth=`)
    assert(flow)
    if (provider === 'apple') assert(result.headers.getSetCookie().some((item) => item.includes('SameSite=None') && item.includes('Secure')))
    return { provider, flow, params: new URL((await result.json()).url).searchParams }
  }

  function finish(attempt, code, cookie = attempt.flow) {
    const fields = new URLSearchParams({ code, state: attempt.params.get('state') })
    const path = `${base}/api/auth/${attempt.provider}/callback`
    return actualFetch(attempt.provider === 'apple' ? path : `${path}?${fields}`, {
      redirect: 'manual', headers: { cookie, ...(attempt.provider === 'apple' ? { origin: 'https://appleid.apple.com', 'sec-fetch-site': 'cross-site' } : {}) },
      ...(attempt.provider === 'apple' ? { method: 'POST', body: fields } : {}),
    })
  }

  function allow(attempt, code, identity) {
    grants.set(code, { provider: attempt.provider, challenge: attempt.params.get('code_challenge'), nonce: attempt.params.get('nonce'), ...identity })
  }

  try {
    assert.deepEqual(await request('/api/auth/providers').then((r) => r.json()), { google: true, apple: true })
    const registration = { name: 'Rota Üyesi', email: 'rota-profile@example.test', password: 'TestPassword!6357', phone: '0532 123 45 67', provinceId: 54, districtId: 1595, returnTo: '/?yer=goreme' }
    assert.equal((await post('register', { ...registration, provinceId: 34 })).status, 400)
    assert.equal((await post('register', registration)).status, 200)
    assert.equal(verification.searchParams.get('yer'), 'goreme')
    assert.equal((await post('verify', { token: verification.hash.slice(8) })).status, 200)
    const loggedIn = await post('login', { email: registration.email, password: registration.password })
    assert.equal(loggedIn.status, 200)
    const session = cookieFor(loggedIn, 'rota_session=')
    assert.equal((await request('/api/auth/profile')).status, 401)
    const profile = await request('/api/auth/profile', { cookie: session }).then((r) => r.json())
    assert.equal(profile.phone, '+905321234567')
    assert.equal(profile.provinceId, 54)
    assert.equal(profile.districtId, 1595)
    const bootstrap = await request('/api/bootstrap', { cookie: session }).then((r) => r.json())
    assert.deepEqual(Object.keys(bootstrap.user).sort(), ['id', 'name'])
    const updated = await post('profile', { name: 'Güncel Ad', phone: '', provinceId: null, districtId: null }, session).then((r) => r.json())
    assert.equal(updated.name, 'Güncel Ad')
    assert.equal(updated.phone, '')
    assert.equal(updated.provinceId, null)

    const google = await begin('google', { returnTo: '/?yer=goreme&next=https://other.example' })
    assert.equal(google.params.get('code_challenge_method'), 'S256')
    allow(google, 'google-first', { email: 'rota-traveler@gmail.com', subject: 'google-person' })
    assert.equal(status(await finish(google, 'google-first', 'unrelated=value')), 'expired')
    assert.equal(exchanged, 0)
    const first = await finish(google, 'google-first')
    assert.equal(status(first), 'new_account')
    assert.equal(new URL(first.headers.get('location'), origin).searchParams.get('yer'), 'goreme')
    assert(cookieFor(first, 'rota_session='))
    assert.equal(status(await finish(google, 'google-first')), 'expired')
    assert.equal(exchanged, 1)
    assert.equal((await post('login', { email: 'rota-traveler@gmail.com', password: registration.password })).status, 401)

    const wrongNonce = await begin('google')
    allow(wrongNonce, 'wrong-nonce', { email: 'rota-traveler@gmail.com', subject: 'google-person', nonce: 'wrong' })
    assert.equal(status(await finish(wrongNonce, 'wrong-nonce')), 'failed')

    const apple = await begin('apple')
    allow(apple, 'apple-collision', { email: registration.email, subject: 'apple-person' })
    const collision = await finish(apple, 'apple-collision')
    assert.equal(status(collision), 'existing_account')
    assert.equal(cookieFor(collision, 'rota_session='), undefined)

    const linking = await begin('apple', { cookie: session, link: true })
    allow(linking, 'apple-link', { email: registration.email, subject: 'apple-person' })
    assert.equal(status(await finish(linking, 'apple-link')), 'linked')
    const linked = await request('/api/auth/profile', { cookie: session }).then((r) => r.json())
    assert.deepEqual(linked.connections, ['apple'])
    const appleLogin = await begin('apple')
    allow(appleLogin, 'apple-login', { email: registration.email, subject: 'apple-person' })
    assert.equal(status(await finish(appleLogin, 'apple-login')), 'signed_in')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('share links keep the item target and discard redirect parameters', () => {
  assert.equal(safeReturnPath('//outside.example/?rota=kas'), '/')
  assert.equal(safeReturnPath('/?yer=goreme&next=https://outside.example'), '/?yer=goreme')
  const url = 'https://rota.example.test/?rota=kas'
  const links = socialLinks(url, 'Kaş Rotası').map((item) => new URL(item.url))
  assert.deepEqual(links.map((item) => item.hostname), ['wa.me', 't.me', 'x.com'])
  assert.equal(links[0].searchParams.get('text'), `Kaş Rotası ${url}`)
  assert.equal(links[2].searchParams.get('url'), url)
})
