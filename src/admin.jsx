import React, { useEffect, useState } from 'react'
import { api } from './api.js'
import { categories, experiences } from './catalog.js'
import { Icon } from './icons.jsx'
import { Dialog } from './ui.jsx'
import './admin.css'

const tabs = [
  ['overview', 'Genel bakış', 'grid'], ['routes', 'Rotalar', 'route'], ['places', 'Keşif yerleri', 'pin'],
  ['notes', 'Ziyaretçi notları', 'flag'], ['members', 'Üyeler', 'user'], ['settings', 'Site ve arama', 'search'],
  ['audit', 'İşlem geçmişi', 'check'],
]
const statusNames = { published: 'Yayında', pending: 'Onay bekliyor', hidden: 'Gizli' }
const totals = [
  ['routes', 'Rota', 'route'], ['places', 'Keşif yeri', 'pin'], ['pending', 'Onay bekleyen', 'flag'],
  ['hidden', 'Gizli içerik', 'eye'], ['notes', 'Görünür not', 'check'], ['members', 'Üye', 'user'],
]
const formatTime = (value) => new Date(value.replace(' ', 'T') + 'Z').toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })

function SettingsForm({ data, onSave, pending }) {
  const { settings, origin, images } = data
  return <form className="admin-form" onSubmit={(event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    onSave({ ...Object.fromEntries(fields), indexing: fields.has('indexing'), review: fields.has('review') })
  }}>
    <div className="admin-columns">
      <label>Site adı<input name="name" defaultValue={settings.name} maxLength="32" required /></label>
      <label>Varsayılan paylaşım görseli<select name="image" defaultValue={settings.image}>{images.map((image) => <option key={image} value={image}>{image.split('/').at(-1)}</option>)}</select></label>
    </div>
    <label>Ana sayfa arama başlığı<input name="title" defaultValue={settings.title} maxLength="70" required /></label>
    <label>Ana sayfa arama açıklaması<textarea name="description" defaultValue={settings.description} rows="2" maxLength="180" required /></label>
    <label>Google Search Console doğrulama kodu<input name="verification" defaultValue={settings.verification} maxLength="150" autoComplete="off" /></label>
    <label className="admin-check"><input name="indexing" type="checkbox" defaultChecked={settings.indexing} />Herkese açık rehberleri arama sonuçlarına aç</label>
    <label className="admin-check"><input name="review" type="checkbox" defaultChecked={settings.review} />Üye paylaşımlarını yayından önce incelemeye al</label>
    <p>{origin?.startsWith('https:') ? `Yayın adresi ${origin}` : 'Arama dizinine açmak için HTTPS yayın adresini sunucuda tanımla.'}</p>
    <div className="detail-actions">
      <button className="button primary" disabled={pending}>Ayarları kaydet</button>
      <a className="button secondary" href="/sitemap.xml" target="_blank" rel="noreferrer">Site haritası</a>
      <a className="button secondary" href="/robots.txt" target="_blank" rel="noreferrer">robots.txt</a>
    </div>
  </form>
}

function ContentForm({ item, section, onSave, pending }) {
  const place = section === 'places'
  const region = item.region || {}
  return <form className="admin-form" onSubmit={(event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const data = Object.fromEntries(fields)
    const coordinates = (key) => data[key] === '' ? null : Number(data[key])
    onSave({ ...data, id: item.id, version: item.control.version, publicPreview: fields.has('publicPreview'),
      publicCoordinates: fields.has('publicCoordinates'),
      latitude: coordinates('latitude'), longitude: coordinates('longitude'), tags: fields.getAll('tags') })
  }}>
    <label>Ad<input name="name" defaultValue={item.name} maxLength="80" required /></label>
    <label>Adres veya bölge<input name="location" defaultValue={item.location} maxLength="340" required /></label>
    <div className="admin-columns">
      <label>İl<input name="province" defaultValue={region.province} maxLength="60" /></label>
      <label>İlçe<input name="district" defaultValue={region.district} maxLength="60" /></label>
    </div>
    <label>Mahalle / köy<input name="neighborhood" defaultValue={region.neighborhood} maxLength="80" /></label>
    <div className="admin-columns">
      <label>Enlem<input type="number" step="any" min="-90" max="90" name="latitude" defaultValue={item.latitude ?? ''} /></label>
      <label>Boylam<input type="number" step="any" min="-180" max="180" name="longitude" defaultValue={item.longitude ?? ''} /></label>
    </div>
    <label>Üye ayrıntısı<textarea name="description" rows="3" defaultValue={item.description} maxLength="600" required /></label>
    {!place && <div className="admin-columns">
      <label>Ana sayfa vitrin başlığı<textarea name="title" defaultValue={item.title || ''} maxLength="75" rows="2" /></label>
      <label>Vitrin özeti<input name="tagline" defaultValue={item.tagline || ''} maxLength="160" /></label>
    </div>}
    <div className="admin-columns">
      <label>Yayın durumu<select name="status" defaultValue={item.control.status}>{Object.entries(statusNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      {place && <label>Kategori<select name="category" defaultValue={item.category}>{categories.slice(1).map(({ id, singular }) => <option key={id} value={id}>{singular}</option>)}</select></label>}
    </div>
    {place && <fieldset className="form-section"><legend>Öneri etiketleri</legend><div className="tag-options">
      {experiences.map(({ id, name }) => <label className="admin-check" key={id}><input type="checkbox" name="tags" value={id} defaultChecked={item.tags?.includes(id)} />{name}</label>)}
    </div></fieldset>}
    <fieldset className="form-section admin-form">
      <legend>Herkese açık sayfa</legend>
      <label className="admin-check"><input type="checkbox" name="publicPreview" defaultChecked={item.control.changes.publicPreview ?? item.control.publicByDefault} />Ön izleme sayfasını herkese aç</label>
      <label className="admin-check"><input type="checkbox" name="publicCoordinates" defaultChecked={item.publicCoordinates} />Harita koordinatlarını ön izlemede göster</label>
      <label>Herkese açık özet<textarea name="publicSummary" defaultValue={item.publicSummary || ''} rows="2" maxLength="320" /></label>
      <label>Arama başlığı<input name="seoTitle" defaultValue={item.seoTitle || ''} maxLength="70" /></label>
      <label>Arama açıklaması<textarea name="seoDescription" defaultValue={item.seoDescription || ''} rows="2" maxLength="180" /></label>
    </fieldset>
    <button className="button primary" disabled={pending}>İçeriği kaydet</button>
  </form>
}

function MemberForm({ item, onSave, pending }) {
  return <form className="admin-form" onSubmit={(event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    onSave({ id: item.id, role: fields.get('role'), suspended: fields.has('suspended') })
  }}>
    <p>{item.name} · {item.emailHint}</p>
    <label>Rol<select name="role" defaultValue={item.role}><option value="member">Üye</option><option value="editor">Editör</option></select></label>
    <label className="admin-check"><input type="checkbox" name="suspended" defaultChecked={item.suspended} />Hesap erişimini askıya al</label>
    <button className="button primary" disabled={pending}>Erişimi kaydet</button>
  </form>
}

export default function AdminDashboard({ role, onAddRoute, onAddPlace, onRefresh }) {
  const administrator = role === 'admin'
  const allowed = administrator ? tabs : tabs.slice(0, 4)
  const [section, setSection] = useState('overview')
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState(null)
  const [editing, setEditing] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let current = true
    setReady(false)
    setError('')
    const queryString = new URLSearchParams({ page: String(page), q: query, status: filter })
    api(`admin/${section}?${queryString}`).then((result) => {
      if (current) { setData(result); setReady(true) }
    }).catch((failure) => { if (current) { setData(null); setError(failure.message); setReady(true) } })
    return () => { current = false }
  }, [section, page, query, filter, revision])

  function open(next, filterBy = '') {
    setSection(next)
    setPage(1)
    setQuery('')
    setFilter(filterBy)
    setData(null)
    setStatus('')
    setError('')
  }

  async function save(fields) {
    setPending(true)
    setError('')
    setStatus('')
    try {
      await api(`admin/${section}`, fields)
      setEditing(null)
      setStatus('Değişiklik kaydedildi.')
      setRevision((value) => value + 1)
      if (section === 'routes' || section === 'places') onRefresh()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  const catalogue = section === 'routes' || section === 'places'
  const searchEnabled = catalogue || ['members', 'notes'].includes(section)
  return <section className="admin-dashboard">
    <aside className="admin-navigation">
      <span className="admin-role"><Icon name="grid" size={17} />{administrator ? 'Yönetici' : 'Editör'}</span>
      <nav aria-label="Yönetim bölümleri">{allowed.map(([id, label, icon]) =>
        <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => open(id)}>
          <Icon name={icon} size={17} />{label}
        </button>)}</nav>
    </aside>
    <div className="admin-body">
      <header className="admin-heading">
        <div><h1>{section === 'overview' ? 'Yönetim paneli' : tabs.find(([id]) => id === section)?.[1]}</h1>
          {section === 'overview' && <p>Yayınları, topluluk içeriklerini ve sitenin görünürlüğünü yönet.</p>}
        </div>
        {catalogue && <button className="button primary" onClick={section === 'routes' ? onAddRoute : onAddPlace}><Icon name="plus" size={17} />{section === 'routes' ? 'Rota ekle' : 'Yer ekle'}</button>}
      </header>
      {status && <p className="admin-notice" role="status">{status}</p>}
      {searchEnabled && <form key={section} className="admin-search" onSubmit={(event) => {
        event.preventDefault()
        setQuery(String(new FormData(event.currentTarget).get('query')).trim())
        setPage(1)
      }}>
        <label><span className="admin-sr">Listede ara</span><input name="query" type="search" maxLength="100" placeholder="Listede ara" /></label>
        <button className="button secondary" type="submit"><Icon name="search" size={17} />Ara</button>
        {catalogue && <label><span className="admin-sr">Yayın durumu</span><select aria-label="Yayın durumu" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1) }}>
          <option value="">Tüm durumlar</option>{Object.entries(statusNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>}
      </form>}
      {!ready && <p className="loading" role="status">Yükleniyor…</p>}
      {error && !editing && <p role="alert" className="form-error">{error} <button className="text-action" onClick={() => setRevision((value) => value + 1)}>Yenile</button></p>}
      {ready && data && section === 'overview' && <div className="admin-metrics">
        {totals.filter(([key]) => data[key] !== undefined).map(([key, label, icon]) => <button key={key} type="button" onClick={() => open(['pending', 'hidden'].includes(key) ? 'routes' : key, ['pending', 'hidden'].includes(key) ? key : '')}>
          <Icon name={icon} size={20} /><strong>{data[key].toLocaleString('tr-TR')}</strong><span>{label}</span>
        </button>)}
        <div className="admin-metrics-note"><button className="text-action" onClick={() => open('places', 'pending')}>İnceleme bekleyen yerleri aç <Icon name="arrow" size={15} /></button></div>
      </div>}
      {ready && data && section === 'settings' && <SettingsForm key={revision} data={data} onSave={save} pending={pending} />}
      {ready && data?.items && <div className="admin-list">
        {!data.items.length && <p className="empty">Bu listede gösterilecek kayıt yok.</p>}
        {data.items.map((item) => <article className="admin-row" key={item.id}>
          {catalogue ? <>
            <div><strong>{item.name}</strong><small>{item.location}{item.control.updated && ` · ${formatTime(item.control.updated)}`}</small></div>
            <span className={`admin-status ${item.control.status}`}>{statusNames[item.control.status]}</span>
            <button className="button secondary" onClick={() => { setError(''); setEditing(item) }}>Düzenle</button>
          </> : section === 'members' ? <>
            <div><strong>{item.name}</strong><small>{item.emailHint} · {item.role === 'admin' ? 'Yönetici' : item.role === 'editor' ? 'Editör' : 'Üye'}</small></div>
            <span className={`admin-status ${item.suspended ? 'hidden' : item.verified ? 'published' : 'pending'}`}>{item.suspended ? 'Askıda' : item.verified ? 'Doğrulandı' : 'Doğrulama bekliyor'}</span>
            {item.role !== 'admin' && item.verified && <button className="button secondary" onClick={() => { setError(''); setEditing(item) }}>Erişimi düzenle</button>}
          </> : section === 'notes' ? <>
            <div><strong>{item.author}</strong><p>{item.body}</p><small>{item.routeId} · {formatTime(item.createdAt)}</small></div>
            <span className={`admin-status ${item.hidden ? 'hidden' : 'published'}`}>{item.hidden ? 'Gizli' : 'Yayında'}</span>
            <button className="button secondary" disabled={pending} onClick={() => save({ id: item.id, hidden: !item.hidden })}>{item.hidden ? 'Görünür yap' : 'Gizle'}</button>
          </> : <div><strong>{item.action}</strong><small>{item.actor} · {item.target} · {formatTime(item.createdAt)}</small></div>}
        </article>)}
        {data.total > data.pageSize && <nav className="admin-pagination" aria-label="Sonuç sayfaları">
          <button className="button secondary" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Önceki</button>
          <span>Sayfa {data.page} / {Math.ceil(data.total / data.pageSize)}</span>
          <button className="button secondary" disabled={data.page * data.pageSize >= data.total} onClick={() => setPage(data.page + 1)}>Sonraki</button>
        </nav>}
      </div>}
    </div>
    {editing && <Dialog onClose={() => { if (!pending) { setEditing(null); setError('') } }}>
      <div className="dialog-content">
        <h2 id="dialog-title">{catalogue ? 'İçeriği düzenle' : 'Üye erişimi'}</h2>
        {error && <p role="alert" className="form-error">{error}</p>}
        {catalogue ? <ContentForm item={editing} section={section} onSave={save} pending={pending} /> :
          <MemberForm item={editing} onSave={save} pending={pending} />}
      </div>
    </Dialog>}
  </section>
}
