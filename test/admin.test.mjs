import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { renderDocument } from '../seo.mjs'

test('server authorizes each admin action and hides moderated content from discovery', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'rota-admin-'))
  const database = join(directory, 'test.sqlite')
  const origin = 'https://rota.example.test'
  const env = { ROTA_DB: database, ROTA_ORIGIN: origin, ROTA_ADMIN_EMAILS: 'admin@example.test' }
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    await rm(directory, { recursive: true, force: true })
  })
  const { makeServer } = await import('../server.mjs')
  const server = await makeServer(undefined, (page) => renderDocument(
    '<!doctype html><title>Rota</title><div id="root"></div>', page, '<main>Public markup</main>',
  ))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const db = new DatabaseSync(database)
  const createUser = db.prepare("INSERT INTO users (id,name,email,password,salt,verified) VALUES (?, ?, ?, '', '', ?)")
  const createSession = db.prepare('INSERT INTO sessions (token,user_id,expires) VALUES (?, ?, ?)')
  function fixture(name, email, verified = 1) {
    const id = randomUUID()
    const token = randomBytes(32).toString('hex')
    createUser.run(id, name, email, verified)
    createSession.run(createHash('sha256').update(token).digest('hex'), id, Date.now() + 60_000)
    return { id, cookie: `rota_session=${token}` }
  }
  const admin = fixture('Admin', 'admin@example.test')
  const editor = fixture('Editor', 'editor@example.test')
  const regular = fixture('Member', 'member@example.test')
  const notVerified = fixture('Pending', 'notverified@example.test', 0)
  db.close()

  function request(path, actor, body, extraHeaders = {}) {
    return fetch(base + path, {
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      headers: { ...(actor && { cookie: actor.cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...extraHeaders },
    })
  }

  const patch = (item, status, extra = {}) => ({
    id: item.id, version: item.control.version, status,
    name: item.name, location: item.location, description: item.description,
    latitude: null, longitude: null, publicPreview: false,
    ...extra,
  })

  try {
    assert.equal((await request('/api/admin/overview')).status, 401)
    assert.equal((await request('/api/admin/overview', regular)).status, 403)
    assert.equal((await request('/api/admin/overview', notVerified)).status, 401)
    assert.equal((await request('/api/admin/overview', admin)).status, 200)
    const members = await request('/api/admin/members', admin).then((res) => res.json())
    assert.equal(members.items.find((member) => member.id === regular.id).emailHint, 'm•••@example.test')
    assert.equal((await request('/api/admin/members', admin, { id: admin.id, role: 'editor', suspended: true })).status, 403)
    assert.equal((await request('/api/admin/members', admin, { id: editor.id, role: 'editor', suspended: false }, { origin: 'https://other.example' })).status, 403)
    assert.equal((await request('/api/admin/members', admin, { id: editor.id, role: 'editor', suspended: false })).status, 200)
    assert.equal((await request('/api/admin/overview', editor)).status, 200)
    assert.equal((await request('/api/admin/settings', editor)).status, 403)
    assert.equal((await request('/api/admin/audit', editor)).status, 403)

    const original = await request('/rotalar/kapadokya')
    const html = await original.text()
    assert.equal(original.status, 200)
    assert.match(html, /rel="canonical" href="https:\/\/rota\.example\.test\/rotalar\/kapadokya"/)
    assert.match(html, /TouristTrip/)
    assert(!html.includes('Sabahı Göreme vadilerinde karşıla'))
    const panel = await request('/yonetim')
    assert.equal(panel.headers.get('x-robots-tag'), 'noindex')
    assert.equal(panel.headers.get('cache-control'), 'private, no-store')

    const route = (await request('/api/admin/routes?q=Kapadokya', editor).then((r) => r.json())).items[0]
    const note = await request('/api/routes/kapadokya/notes', regular, { body: 'Public visitor note' }).then((r) => r.json())
    assert.equal(note.notes.length, 1)
    assert.equal((await request('/api/admin/notes', editor, { id: note.notes[0].id, hidden: true })).status, 200)
    assert.equal((await request('/api/routes/kapadokya/view', regular, {}).then((r) => r.json())).notes.length, 0)

    const changes = patch(route, 'hidden', { publicPreview: true })
    assert.equal((await request('/api/admin/routes', editor, changes)).status, 200)
    assert.equal((await request('/api/admin/routes', editor, changes)).status, 409)
    assert.equal((await request('/rotalar/kapadokya')).status, 404)
    assert(!(await request('/sitemap.xml').then((r) => r.text())).includes('/rotalar/kapadokya'))
    const catalog = await request('/api/bootstrap', regular).then((r) => r.json())
    assert(!catalog.routes.some((item) => item.id === route.id))
    assert(!catalog.places.some((item) => item.routeId === route.id))

    const settings = await request('/api/admin/settings', admin).then((r) => r.json())
    assert.equal((await request('/api/admin/settings', admin, { ...settings.settings, review: true, indexing: false })).status, 200)
    assert.equal((await request('/')).headers.get('x-robots-tag'), 'noindex')
    assert(!(await request('/sitemap.xml').then((r) => r.text())).includes('<loc>'))
    const image = await readFile(new URL('../public/images/goreme.jpg', import.meta.url))
    const published = await request('/api/routes', regular, {
      name: 'Yeni deneme rotası', description: 'Üyelerden gelen paylaşım inceleme sırasında.', location: 'Nevşehir',
      photo: `data:image/jpeg;base64,${image.toString('base64')}`,
    }).then((r) => r.json())
    assert.equal(published.moderationStatus, 'pending')
    assert.equal((await request(published.image, regular)).status, 404)
    const pending = (await request('/api/admin/routes?status=pending', editor).then((r) => r.json())).items.find((item) => item.id === published.id)
    assert.equal((await request('/api/admin/routes', editor, patch(pending, 'published'))).status, 200)
    assert.equal((await request(published.image, regular)).status, 200)
    assert.equal((await request(`/rotalar/${published.id}`)).status, 404)
    const routeForPreview = (await request('/api/admin/routes?q=Yeni', editor).then((r) => r.json())).items.find((item) => item.id === published.id)
    const location = { latitude: 38.643176, longitude: 34.827703 }
    assert.equal((await request('/api/admin/routes', editor, patch(routeForPreview, 'published', {
      publicPreview: true, ...location,
    }))).status, 200)
    assert(!(await request(`/rotalar/${published.id}`).then((r) => r.text())).includes(String(location.latitude)))
    const routeForMap = (await request('/api/admin/routes?q=Yeni', editor).then((r) => r.json())).items.find((item) => item.id === published.id)
    assert.equal((await request('/api/admin/routes', editor, patch(routeForMap, 'published', {
      publicPreview: true, publicCoordinates: true, ...location,
    }))).status, 200)
    assert((await request(`/rotalar/${published.id}`).then((r) => r.text())).includes(String(location.latitude)))
    assert.equal((await request('/api/admin/members', admin, { id: editor.id, role: 'editor', suspended: true })).status, 200)
    assert.equal((await request('/api/admin/overview', editor)).status, 401)
    assert((await request('/api/admin/audit', admin).then((r) => r.json())).items.length >= 6)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
