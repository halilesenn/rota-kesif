import { randomUUID } from 'node:crypto'
import { categories, experiences } from './src/catalog.js'
import { routes, featuredPlaces } from './catalog-data.mjs'

export function makeCommunity(db, { RequestError, json, readBody, readText, readImage, auth, governance }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS routes (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
      location TEXT NOT NULL, description TEXT NOT NULL, latitude REAL, longitude REAL,
      photo BLOB NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS engagement (
      kind TEXT NOT NULL, item_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
      liked INTEGER NOT NULL DEFAULT 0, viewed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (kind, item_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS like_activity (
      kind TEXT NOT NULL, item_id TEXT NOT NULL, actor TEXT NOT NULL REFERENCES users(id),
      owner TEXT NOT NULL REFERENCES users(id), item_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, read INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (kind, item_id, actor)
    );
    CREATE INDEX IF NOT EXISTS activity_owner ON like_activity(owner, created_at);
    CREATE TABLE IF NOT EXISTS route_notes (
      id INTEGER PRIMARY KEY, route_id TEXT NOT NULL, author TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS route_notes_route ON route_notes(route_id, id DESC);
  `)
  const columns = new Set(db.prepare('PRAGMA table_info(places)').all().map((row) => row.name))
  if (!columns.has('owner')) db.exec('ALTER TABLE places ADD COLUMN owner TEXT REFERENCES users(id)')
  if (!columns.has('latitude')) db.exec('ALTER TABLE places ADD COLUMN latitude REAL')
  if (!columns.has('longitude')) db.exec('ALTER TABLE places ADD COLUMN longitude REAL')
  if (!columns.has('metadata')) db.exec("ALTER TABLE places ADD COLUMN metadata TEXT NOT NULL DEFAULT '{}'")
  const routeColumns = db.prepare('PRAGMA table_info(routes)').all()
  if (!routeColumns.some((column) => column.name === 'metadata')) db.exec("ALTER TABLE routes ADD COLUMN metadata TEXT NOT NULL DEFAULT '{}'")

  const routeFields = 'id, owner, name, location, description, latitude, longitude, metadata'
  const placeFields = 'id, owner, route_id AS routeId, category, name, location, description, latitude, longitude, metadata'
  const getRoute = db.prepare(`SELECT ${routeFields} FROM routes WHERE id = ?`)
  const getPlace = db.prepare(`SELECT ${placeFields} FROM places WHERE id = ?`)
  const getRoutes = db.prepare(`SELECT ${routeFields} FROM routes ORDER BY created_at DESC, rowid DESC`)
  const getPlaces = db.prepare(`SELECT ${placeFields} FROM places ORDER BY created_at DESC, rowid DESC`)
  const createRoute = db.prepare('INSERT INTO routes (id, owner, name, location, description, latitude, longitude, photo, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const createPlace = db.prepare('INSERT INTO places (id, owner, route_id, category, name, location, description, latitude, longitude, photo, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const getRoutePhoto = db.prepare('SELECT photo FROM routes WHERE id = ?')
  const getPlacePhoto = db.prepare('SELECT photo FROM places WHERE id = ?')
  const counts = db.prepare('SELECT kind, item_id, SUM(liked) AS likes, SUM(viewed) AS views, MAX(CASE WHEN user_id = ? THEN liked ELSE 0 END) AS liked FROM engagement GROUP BY kind, item_id')
  const countOne = db.prepare('SELECT SUM(liked) AS likes, SUM(viewed) AS views, MAX(CASE WHEN user_id = ? THEN liked ELSE 0 END) AS liked FROM engagement WHERE kind = ? AND item_id = ?')
  const setViewed = db.prepare('INSERT INTO engagement (kind, item_id, user_id, viewed) VALUES (?, ?, ?, 1) ON CONFLICT(kind, item_id, user_id) DO UPDATE SET viewed = 1 WHERE viewed = 0')
  const setLiked = db.prepare('INSERT INTO engagement (kind, item_id, user_id, liked) VALUES (?, ?, ?, ?) ON CONFLICT(kind, item_id, user_id) DO UPDATE SET liked = excluded.liked')
  const recordLike = db.prepare('INSERT OR IGNORE INTO like_activity (kind, item_id, actor, owner, item_name) VALUES (?, ?, ?, ?, ?)')
  const unread = db.prepare('SELECT COUNT(*) AS count FROM like_activity WHERE owner = ? AND read = 0')
  const activity = db.prepare(`SELECT a.kind, a.item_id AS itemId, a.item_name AS itemName, a.created_at AS createdAt,
    a.read, u.name AS actor FROM like_activity a JOIN users u ON u.id = a.actor WHERE a.owner = ? ORDER BY a.created_at DESC, a.rowid DESC LIMIT 100`)
  const markRead = db.prepare('UPDATE like_activity SET read = 1 WHERE owner = ? AND read = 0')
  const addNote = db.prepare('INSERT INTO route_notes (route_id, author, body) VALUES (?, ?, ?)')
  const notes = db.prepare(`SELECT n.id, n.body, n.created_at AS createdAt, u.name AS author
    FROM route_notes n JOIN users u ON u.id = n.author
    WHERE n.route_id = ? AND NOT EXISTS (SELECT 1 FROM hidden_notes h WHERE h.id = n.id) ORDER BY n.id DESC LIMIT 100`)

  const stats = (row) => ({ likes: row?.likes || 0, views: row?.views || 0, liked: Boolean(row?.liked) })
  const withPhoto = (kind, item) => {
    if (item.image) return item
    const { metadata, ...fields } = item
    return { ...fields, ...JSON.parse(metadata || '{}'), image: `/api/photos/${kind}/${item.id}`, community: true }
  }
  const itemById = (kind, id) => kind === 'route' ? routes.find((r) => r.id === id) || getRoute.get(id) : featuredPlaces.find((p) => p.id === id) || getPlace.get(id)
  const preview = ({ id, name, location, image, category, example, routeId, title, tagline, alt }) => ({
    id, name, location, image: image.startsWith('/images/') ? image : '/images/kapadokya.jpg', category, example, routeId, title, tagline, alt, preview: true,
  })
  const getControl = (kind, id, controls) => controls.get(`${kind}:${id}`) || governance.defaultControl(kind, id)

  function catalog() {
    const controls = governance.controls()
    function listing(kind, items) {
      return items.map((item) => {
        const control = getControl(kind, item.id, controls)
        return { ...withPhoto(kind, item), ...control.changes, control }
      })
    }
    const allRoutes = listing('route', [...routes, ...getRoutes.all()])
    const allPlaces = listing('place', [...featuredPlaces, ...getPlaces.all()])
    return { routes: allRoutes, places: allPlaces }
  }

  function isVisible(kind, id, item) {
    return item && governance.control(kind, id).status === 'published' &&
      (kind === 'route' || governance.control('route', item.routeId).status === 'published')
  }

  function publicCatalog(all = catalog()) {
    const visible = new Set(all.routes.filter((item) => item.control.status === 'published').map((item) => item.id))
    const byType = (kind, rows) => rows.filter((item) => governance.isPublic(kind, item.id, item.control))
    return {
      routes: byType('route', all.routes),
      places: byType('place', all.places).filter((item) => visible.has(item.routeId)),
    }
  }

  function guestCatalog(all = catalog()) {
    const visible = new Set(all.routes.filter((item) => item.control.status === 'published').map((item) => item.id))
    return {
      user: null, unread: 0,
      routes: all.routes.filter((item) => governance.isPublic('route', item.id, item.control)).map(preview),
      places: all.places.filter((item, index) => item.control.status === 'published' && visible.has(item.routeId) &&
        (index < 3 || governance.isPublic('place', item.id, item.control))).map(preview),
    }
  }

  function memberItem(kind, item, row, control = governance.control(kind, item.id)) {
    const { seoTitle, seoDescription, publicSummary, publicPreview, publicCoordinates, ...changes } = control.changes
    return { ...withPhoto(kind, item), ...changes, ...stats(row) }
  }

  function savedItem(kind, item, user, create) {
    const status = governance.settings().review && !user.role ? 'pending' : 'published'
    governance.transaction(() => {
      create()
      if (status === 'pending') governance.setContent(kind, item.id, status)
    })
    return { ...memberItem(kind, item), moderationStatus: status }
  }

  function requireUser(user) {
    if (!user) throw new RequestError(401, 'Devam etmek için doğrulanmış hesabınla giriş yap.')
  }

  function coordinates(body) {
    if (body.latitude == null && body.longitude == null) return [null, null]
    if (!Number.isFinite(body.latitude) || !Number.isFinite(body.longitude) || Math.abs(body.latitude) > 90 || Math.abs(body.longitude) > 180) {
      throw new RequestError(400, 'Konum koordinatları geçersiz.')
    }
    return [Number(body.latitude.toFixed(6)), Number(body.longitude.toFixed(6))]
  }

  function getRegion(body) {
    if (body.region == null) return null
    const region = body.region
    if (typeof region !== 'object' || Array.isArray(region)) throw new RequestError(400, 'Bölge bilgisi geçersiz.')
    const province = readText(region, 'province', 60, 'İl')
    const district = readText(region, 'district', 60, 'İlçe')
    const neighborhood = region.neighborhood ? readText(region, 'neighborhood', 80, 'Mahalle') : ''
    return { province, district, neighborhood }
  }

  function getItinerary(body) {
    if (body.itinerary == null) return []
    if (!Array.isArray(body.itinerary) || body.itinerary.length > 12) throw new RequestError(400, 'Bir rotaya en fazla 12 planlı durak eklenebilir.')
    return body.itinerary.map((stop) => {
      if (!stop || typeof stop !== 'object') throw new RequestError(400, 'Durak bilgisi geçersiz.')
      return { id: randomUUID(), name: readText(stop, 'name', 80, 'Durak adı'), location: readText(stop, 'location', 100, 'Durak adresi') }
    })
  }

  function getTags(body) {
    if (body.tags == null) return []
    if (!Array.isArray(body.tags) || body.tags.length > experiences.length || !body.tags.every((id) => experiences.some((tag) => tag.id === id))) {
      throw new RequestError(400, 'Deneyim etiketleri geçersiz.')
    }
    return [...new Set(body.tags)]
  }

  async function handle(req, res, path) {
    const user = auth.user(req)
    if (path === '/api/bootstrap' && req.method === 'GET') {
      if (!user) return json(res, 200, guestCatalog())
      const totals = new Map(counts.all(user.id).map((row) => [`${row.kind}:${row.item_id}`, row]))
      const all = catalog()
      const visibleRoutes = all.routes.filter(({ control }) => control.status === 'published')
      const routeIds = new Set(visibleRoutes.map(({ id }) => id))
      function visibleItem(kind, item) {
        const { control, seoTitle, seoDescription, publicSummary, publicPreview, publicCoordinates, ...data } = item
        return memberItem(kind, data, totals.get(`${kind}:${item.id}`), control)
      }
      return json(res, 200, {
        user, unread: unread.get(user.id).count,
        routes: visibleRoutes.map((item) => visibleItem('route', item)),
        places: all.places.filter(({ control, routeId }) => control.status === 'published' && routeIds.has(routeId)).map((item) => visibleItem('place', item)),
      })
    }
    requireUser(user)
    if (path === '/api/activity') {
      if (req.method === 'GET') return json(res, 200, activity.all(user.id))
      if (req.method === 'POST') {
        markRead.run(user.id)
        return json(res, 200, { ok: true })
      }
    }
    const photo = /^\/api\/photos\/(?:(route|place)\/)?([\da-f-]{36})$/.exec(path)
    if (photo && ['GET', 'HEAD'].includes(req.method)) {
      const kind = photo[1] === 'route' ? 'route' : 'place'
      const record = isVisible(kind, photo[2], itemById(kind, photo[2])) && (kind === 'route' ? getRoutePhoto : getPlacePhoto).get(photo[2])
      if (!record) throw new RequestError(404, 'Fotoğraf bulunamadı.')
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': record.photo.length, 'Cache-Control': 'private, no-store' })
      return res.end(req.method === 'HEAD' ? undefined : record.photo)
    }
    if (['/api/routes', '/api/places'].includes(path) && req.method === 'POST') {
      auth.limit(`publish:${user.id}`, 20, 60 * 60_000)
      const body = await readBody(req)
      const [latitude, longitude] = coordinates(body)
      const region = getRegion(body)
      const address = body.location === undefined || body.location === '' ? '' : readText(body, 'location', 100, 'Adres')
      const location = [address, region?.neighborhood, region?.district, region?.province].filter(Boolean).join(', ')
      if (!location) throw new RequestError(400, 'Bir bölge seç veya adres yaz.')
      const item = {
        id: randomUUID(), owner: user.id, name: readText(body, 'name', 80, 'Ad'),
        location, description: readText(body, 'description', 600, 'Açıklama'),
        latitude, longitude,
      }
      const image = readImage(body.photo)
      const fields = [item.name, item.location, item.description, latitude, longitude, image]
      if (path === '/api/routes') {
        const metadata = JSON.stringify({ region, itinerary: getItinerary(body) })
        return json(res, 201, savedItem('route', { ...item, metadata }, user, () => createRoute.run(item.id, user.id, ...fields, metadata)))
      }
      if (typeof body.routeId !== 'string' || !isVisible('route', body.routeId, itemById('route', body.routeId))) throw new RequestError(400, 'Yayında olan bir rota seç.')
      if (!categories.slice(1).some((category) => category.id === body.category)) throw new RequestError(400, 'Bir kategori seç.')
      const metadata = JSON.stringify({ region, tags: getTags(body) })
      return json(res, 201, savedItem('place', { ...item, routeId: body.routeId, category: body.category, metadata }, user,
        () => createPlace.run(item.id, user.id, body.routeId, body.category, ...fields, metadata)))
    }
    const match = /^\/api\/(routes|places)\/([\w-]{1,80})\/(view|like|notes)$/.exec(path)
    if (!match || req.method !== 'POST') throw new RequestError(404, 'Sayfa bulunamadı.')
    const [, collection, id, operation] = match
    const kind = collection === 'routes' ? 'route' : 'place'
    const item = itemById(kind, id)
    if (!isVisible(kind, id, item)) throw new RequestError(404, 'İçerik bulunamadı.')
    if (operation === 'view') {
      setViewed.run(kind, id, user.id)
    } else if (operation === 'like') {
      const { liked } = await readBody(req)
      if (typeof liked !== 'boolean') throw new RequestError(400, 'Beğeni durumu geçersiz.')
      db.exec('BEGIN')
      try {
        setLiked.run(kind, id, user.id, Number(liked))
        if (liked && item.owner && item.owner !== user.id) recordLike.run(kind, id, user.id, item.owner, item.name)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } else {
      if (kind !== 'route') throw new RequestError(404, 'Sayfa bulunamadı.')
      auth.limit(`notes:${user.id}`, 20, 60 * 60_000)
      const body = await readBody(req)
      addNote.run(id, user.id, readText(body, 'body', 500, 'Ziyaretçi notu'))
    }
    const result = memberItem(kind, item, countOne.get(user.id, kind, id))
    if (kind === 'route') result.notes = notes.all(id)
    return json(res, 200, result)
  }

  return { handle, catalog, publicCatalog, guestCatalog, itemById, coordinates }
}
