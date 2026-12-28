const defaults = {
  name: 'Rota',
  title: 'Rota | Türkiye Gezi Rotaları ve Yerel Keşifler',
  description: 'Türkiye’deki gezi rotalarını, tarihî durakları, doğa alanlarını ve yerel önerileri keşfet.',
  image: '/images/kapadokya.jpg',
  verification: '',
  indexing: true,
  review: false,
}
const initialPublic = {
  route: new Set(['kapadokya', 'kas', 'istanbul']),
  place: new Set(['goreme']),
}

export function makeGovernance(db) {
  const admins = new Set((process.env.ROTA_ADMIN_EMAILS || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean))
  db.exec(`
    CREATE TABLE IF NOT EXISTS account_access (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'editor')),
      suspended INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS content_control (
      kind TEXT NOT NULL CHECK (kind IN ('route', 'place')),
      item_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'pending', 'hidden')),
      metadata TEXT NOT NULL DEFAULT '{}',
      updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      version INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (kind, item_id)
    );
    CREATE TABLE IF NOT EXISTS hidden_notes (id INTEGER PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS site_settings (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS edit_audit (
      id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `)
  const access = db.prepare('SELECT role, suspended FROM account_access WHERE user_id = ?')
  const saveAccount = db.prepare('INSERT INTO account_access (user_id, role, suspended) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET role = excluded.role, suspended = excluded.suspended')
  const item = db.prepare('SELECT status, metadata, updated, version FROM content_control WHERE kind = ? AND item_id = ?')
  const allItems = db.prepare('SELECT kind, item_id, status, metadata, updated, version FROM content_control')
  const saveItem = db.prepare(`INSERT INTO content_control (kind, item_id, status, metadata) VALUES (?, ?, ?, ?)
    ON CONFLICT(kind, item_id) DO UPDATE SET status = excluded.status, metadata = excluded.metadata, updated = CURRENT_TIMESTAMP, version = content_control.version + 1`)
  const hideNote = db.prepare('INSERT OR IGNORE INTO hidden_notes (id) VALUES (?)')
  const restoreNote = db.prepare('DELETE FROM hidden_notes WHERE id = ?')
  const getSettings = db.prepare('SELECT value FROM site_settings WHERE id = 1')
  const saveSettings = db.prepare('INSERT INTO site_settings (id, value) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value')
  const log = db.prepare('INSERT INTO edit_audit (actor, action, target) VALUES (?, ?, ?)')
  const audit = db.prepare('SELECT a.id, COALESCE(u.name, a.actor) AS actor, a.action, a.target, a.created_at AS createdAt FROM edit_audit a LEFT JOIN users u ON u.id = a.actor ORDER BY a.id DESC LIMIT 100')

  function permissions(user) {
    const record = access.get(user.id)
    if (user.verified && admins.has(user.email)) return { role: 'admin', suspended: false }
    return { role: record?.role || 'member', suspended: Boolean(record?.suspended) }
  }

  function control(kind, id, row) {
    return { status: row?.status || 'published', updated: row?.updated, version: row?.version || 0, changes: JSON.parse(row?.metadata || '{}'), publicByDefault: initialPublic[kind].has(id) }
  }

  return {
    permissions,
    setAccount(id, role, suspended) {
      saveAccount.run(id, role, Number(suspended))
      if (suspended) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
    },
    control(kind, id) { return control(kind, id, item.get(kind, id)) },
    defaultControl(kind, id) { return control(kind, id) },
    controls() { return new Map(allItems.all().map((row) => [`${row.kind}:${row.item_id}`, control(row.kind, row.item_id, row)])) },
    isPublic(kind, id, record) {
      const current = record || control(kind, id, item.get(kind, id))
      return current.status === 'published' && (current.changes.publicPreview ?? current.publicByDefault)
    },
    setContent(kind, id, status, changes = {}) { saveItem.run(kind, id, status, JSON.stringify(changes)) },
    setNote(id, hidden) { (hidden ? hideNote : restoreNote).run(id) },
    settings() { return { ...defaults, ...JSON.parse(getSettings.get()?.value || '{}') } },
    setSettings(settings) { saveSettings.run(JSON.stringify(settings)) },
    history() { return audit.all() },
    transaction(operation) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = operation()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    record(actor, action, target) { log.run(actor, action, target) },
  }
}
