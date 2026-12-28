import { categories, experiences } from './src/catalog.js'
import { featuredPlaces, routes } from './catalog-data.mjs'

const states = new Set(['published', 'pending', 'hidden'])
const pageSize = 25
const lower = (value) => value.toLocaleLowerCase('tr')
const images = [...new Set([...routes, ...featuredPlaces].map((item) => item.image))]

export function makeAdmin(db, { auth, community, governance, RequestError, json, readBody, readText }) {
  const userById = db.prepare('SELECT id, name, email, verified FROM users WHERE id = ?')
  const memberRows = db.prepare('SELECT id, name, email, verified FROM users ORDER BY rowid DESC')
  const memberCount = db.prepare('SELECT COUNT(*) AS count FROM users')
  const noteCount = db.prepare('SELECT COUNT(*) AS count FROM route_notes WHERE id NOT IN (SELECT id FROM hidden_notes)')
  const noteById = db.prepare('SELECT id FROM route_notes WHERE id = ?')
  const notesList = db.prepare(`
    SELECT n.id, n.route_id AS routeId, n.body, u.name AS author, n.created_at AS createdAt, h.id IS NOT NULL AS hidden
    FROM route_notes n JOIN users u ON u.id = n.author LEFT JOIN hidden_notes h ON h.id = n.id
    ORDER BY n.id DESC
  `)

  function optional(body, key, max, label) {
    if (body[key] == null || body[key] === '') return ''
    return readText(body, key, max, label)
  }

  function boolean(body, key) {
    if (typeof body[key] !== 'boolean') throw new RequestError(400, 'Ayar değeri geçersiz.')
    return body[key]
  }

  function page(items, url) {
    const raw = Number(url.searchParams.get('page'))
    const index = Math.min(Math.ceil(items.length / pageSize) || 1, Number.isSafeInteger(raw) && raw > 0 ? raw : 1)
    return { items: items.slice((index - 1) * pageSize, index * pageSize), page: index, total: items.length, pageSize }
  }

  function search(items, query, toText) {
    return query ? items.filter((entry) => lower(toText(entry)).includes(query)) : items
  }

  function audit(actor, action, target, operation) {
    return governance.transaction(() => {
      const result = operation()
      governance.record(actor.id, action, target)
      return result
    })
  }

  return async function handle(req, res, url) {
    const actor = auth.user(req)
    if (!actor) throw new RequestError(401, 'Yönetim paneline erişmek için giriş yap.')
    if (!actor.role) throw new RequestError(403, 'Bu işlem için yönetim yetkisi gerekiyor.')
    const section = url.pathname.slice('/api/admin/'.length)
    if (['members', 'settings', 'audit'].includes(section) && actor.role !== 'admin') {
      throw new RequestError(403, 'Bu işlem yalnızca yöneticiler için.')
    }

    if (req.method === 'GET') {
      const query = lower((url.searchParams.get('q') || '').trim().slice(0, 100))
      if (section === 'settings') return json(res, 200, { settings: governance.settings(), images, origin: auth.appOrigin })
      if (section === 'audit') return json(res, 200, { items: governance.history() })
      if (section === 'members') {
        const rows = search(memberRows.all(), query, (user) => `${user.name} ${user.email}`).map((user) => {
          const [local, domain] = user.email.split('@')
          return { id: user.id, name: user.name, emailHint: `${local.slice(0, 1)}•••@${domain}`, verified: Boolean(user.verified), ...governance.permissions(user) }
        })
        return json(res, 200, page(rows, url))
      }
      if (section === 'notes') return json(res, 200, page(search(notesList.all(), query, (note) => `${note.body} ${note.author}`), url))
      const catalog = community.catalog()
      if (section === 'overview') {
        const all = [...catalog.routes, ...catalog.places]
        return json(res, 200, {
          routes: catalog.routes.length, places: catalog.places.length,
          pending: all.filter((item) => item.control.status === 'pending').length,
          hidden: all.filter((item) => item.control.status === 'hidden').length,
          notes: noteCount.get().count,
          ...(actor.role === 'admin' && { members: memberCount.get().count }),
        })
      }
      if (section === 'routes' || section === 'places') {
        const state = url.searchParams.get('status')
        const rows = search(catalog[section].filter((item) => !states.has(state) || item.control.status === state), query, (item) => `${item.name} ${item.location}`)
        return json(res, 200, page(rows, url))
      }
    }

    if (req.method !== 'POST') throw new RequestError(404, 'Yönetim işlemi bulunamadı.')
    auth.limit(`admin:${actor.id}`, 80, 60_000)
    const body = await readBody(req)
    if (section === 'settings') {
      const settings = {
        name: readText(body, 'name', 32, 'Site adı'),
        title: readText(body, 'title', 70, 'Arama başlığı'),
        description: readText(body, 'description', 180, 'Arama açıklaması'),
        image: body.image,
        verification: optional(body, 'verification', 150, 'Doğrulama kodu'),
        indexing: boolean(body, 'indexing'), review: boolean(body, 'review'),
      }
      if (!images.includes(settings.image) || (settings.verification && !/^[a-zA-Z0-9_-]{8,150}$/.test(settings.verification))) {
        throw new RequestError(400, 'Paylaşım görselini veya Search Console kodunu kontrol et.')
      }
      audit(actor, 'Site ayarları güncellendi', 'site', () => governance.setSettings(settings))
      return json(res, 200, { settings })
    }
    if (section === 'members') {
      const member = userById.get(readText(body, 'id', 80, 'Üye'))
      if (!member || !member.verified) throw new RequestError(404, 'Doğrulanmış üye bulunamadı.')
      if (member.id === actor.id || governance.permissions(member).role === 'admin') throw new RequestError(403, 'Yönetici rolü bu panelden değiştirilemez.')
      if (!['member', 'editor'].includes(body.role)) throw new RequestError(400, 'Geçerli bir rol seç.')
      const suspended = boolean(body, 'suspended')
      audit(actor, 'Üye erişimi güncellendi', member.id, () => governance.setAccount(member.id, body.role, suspended))
      return json(res, 200, { ok: true })
    }
    if (section === 'notes') {
      if (!Number.isSafeInteger(body.id) || !noteById.get(body.id)) throw new RequestError(404, 'Not bulunamadı.')
      const hidden = boolean(body, 'hidden')
      audit(actor, hidden ? 'Not gizlendi' : 'Not görünür yapıldı', String(body.id), () => governance.setNote(body.id, hidden))
      return json(res, 200, { ok: true })
    }
    if (section === 'routes' || section === 'places') {
      const kind = section === 'routes' ? 'route' : 'place'
      const id = readText(body, 'id', 80, 'İçerik')
      const item = community.itemById(kind, id)
      if (!item) throw new RequestError(404, 'İçerik bulunamadı.')
      if (!states.has(body.status)) throw new RequestError(400, 'Yayın durumunu seç.')
      const [latitude, longitude] = community.coordinates(body)
      const province = optional(body, 'province', 60, 'İl')
      const district = optional(body, 'district', 60, 'İlçe')
      const neighborhood = optional(body, 'neighborhood', 80, 'Mahalle')
      if (!province && (district || neighborhood)) throw new RequestError(400, 'İlçe veya mahalle için il bilgisi gir.')
      const changes = {
        name: readText(body, 'name', 80, 'Ad'), location: readText(body, 'location', 340, 'Konum'),
        description: readText(body, 'description', 600, 'Açıklama'),
        latitude, longitude, publicPreview: boolean(body, 'publicPreview'),
        publicCoordinates: body.publicCoordinates === true,
        seoTitle: optional(body, 'seoTitle', 70, 'Arama başlığı'),
        seoDescription: optional(body, 'seoDescription', 180, 'Arama açıklaması'),
        publicSummary: optional(body, 'publicSummary', 320, 'Herkese açık özet'),
        region: province ? { province, district, neighborhood } : null,
      }
      if (changes.publicCoordinates && (!changes.publicPreview || latitude === null)) {
        throw new RequestError(400, 'Koordinatları açmak için herkese açık ön izleme ve geçerli bir konum gir.')
      }
      if (kind === 'place') {
        if (!categories.some(({ id }) => id !== 'all' && id === body.category)) throw new RequestError(400, 'Bir kategori seç.')
        changes.category = body.category
        if (!Array.isArray(body.tags) || body.tags.length > experiences.length || body.tags.some((id) => !experiences.some((tag) => tag.id === id))) {
          throw new RequestError(400, 'Deneyim etiketi geçersiz.')
        }
        changes.tags = [...new Set(body.tags)]
      } else {
        changes.title = optional(body, 'title', 75, 'Vitrin başlığı')
        changes.tagline = optional(body, 'tagline', 160, 'Vitrin özeti')
      }
      audit(actor, 'İçerik güncellendi', `${kind}:${id}`, () => {
        const current = governance.control(kind, id)
        if (body.version !== current.version) throw new RequestError(409, 'Bu içerik değişti. Listeyi yenileyip tekrar düzenle.')
        governance.setContent(kind, id, body.status, { ...current.changes, ...changes })
      })
      return json(res, 200, { ok: true })
    }
    throw new RequestError(404, 'Yönetim işlemi bulunamadı.')
  }
}
