import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { categories } from './catalog.js'
import { api, directions } from './api.js'
import { Icon } from './icons.jsx'
import { Hero, PlaceCard, Dialog, PublishForm, Counts, categoryOf } from './ui.jsx'
import { Account, Activity, Profile, ShareDialog, VisitorNotes } from './member.jsx'
import { RecommendationPage, matchesSearch } from './recommend.jsx'
import { routeStops, useJourney } from './journey.js'
import { TripDialog } from './trip.jsx'
import { sharedTarget } from './share.js'
const AdminDashboard = lazy(() => import('./admin.jsx'))

const tabs = [
  { id: 'explore', name: 'Keşfet', icon: 'compass' },
  { id: 'routes', name: 'Rotalar', icon: 'route' },
  { id: 'recommend', name: 'Öneriler', icon: 'mountain' },
  { id: 'saved', name: 'Favoriler', icon: 'heart' },
]
const initialCatalog = { user: null, routes: [], places: [], unread: 0 }
const collection = (type) => type === 'route' ? 'routes' : 'places'
const favoriteKey = (id) => `rota:favorites:${id}`
const guestMessage = 'Rotaların tamamını, durak ayrıntılarını ve ziyaretçi notlarını görmek için giriş yap.'
const oauthMessages = {
  unavailable: 'Bu giriş yöntemi şu anda etkin değil.',
  expired: 'Giriş isteğinin süresi doldu. Yeniden dene.',
  cancelled: 'Sosyal hesapla giriş iptal edildi.',
  failed: 'Sosyal hesapla giriş tamamlanamadı. Yeniden dene.',
  existing_account: 'Bu e-posta bir Rota hesabına bağlı. Önce hesabına giriş yap, ardından Hesabım’dan sosyal hesabını bağla.',
  email_required: 'Önce e-posta adresini doğrulayarak Rota’ya üye ol. Ardından Hesabım’dan sosyal hesabını bağlayabilirsin.',
  linked: 'Sosyal hesabın bağlandı.',
  link_cancelled: 'Hesap bağlama işlemi iptal edildi.',
  link_failed: 'Sosyal hesap bağlanamadı. Yeniden dene.',
  connection_exists: 'Bu sağlayıcı hesabı ya da bu giriş yöntemi zaten başka bir bağlantıda kullanılıyor.',
  suspended: 'Hesabın askıya alınmış.',
}

function readFavorites(user) {
  if (!user) return new Set()
  try {
    const ids = JSON.parse(localStorage.getItem(favoriteKey(user.id)) || '[]')
    return new Set(Array.isArray(ids) ? ids : [])
  } catch {
    return new Set()
  }
}

export function App({ initial = {} }) {
  const page = initial.page
  const siteName = initial.site?.name || 'Rota'
  const [catalog, setCatalog] = useState(initial.catalog || initialCatalog)
  const [view, setView] = useState(() => {
    if (page?.kind === 'admin' || page?.kind === 'routes') return page.kind
    if (page?.item || page?.kind === 'missing') return 'public-page'
    return 'explore'
  })
  const [adminRevision, setAdminRevision] = useState(0)
  const [slide, setSlide] = useState(0)
  const [category, setCategory] = useState('all')
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [favorites, setFavorites] = useState(new Set())
  const [loadState, setLoadState] = useState(initial.catalog ? 'ready' : 'loading')
  const [modal, setModal] = useState(null)
  const [unread, setUnread] = useState(0)
  const [activity, setActivity] = useState([])
  const [activityLoading, setActivityLoading] = useState(false)
  const [activityError, setActivityError] = useState('')
  const [notice, setNotice] = useState(null)
  const [liking, setLiking] = useState(false)
  const results = useRef(null)
  const noticeTimer = useRef(null)
  const openedSharedLink = useRef('')
  const processedOAuth = useRef(false)
  const { routes, places, user } = catalog
  const tracker = useJourney(user?.id, routes, places)
  const tripRoute = routes.find((route) => route.id === tracker.journey?.routeId)
  const slides = routes.filter((route) => route.title)
  const currentSlide = slide % Math.max(slides.length, 1)
  const routeOf = (place) => routes.find((route) => route.id === place.routeId)

  async function loadCatalog(background = false) {
    if (!background) setLoadState('loading')
    try {
      const data = await api('bootstrap')
      setCatalog(data)
      setFavorites(readFavorites(data.user))
      setUnread(data.unread || 0)
      setLoadState('ready')
    } catch (error) {
      setCatalog(initialCatalog)
      setLoadState('error')
      throw error
    }
  }

  useEffect(() => {
    loadCatalog(Boolean(initial.catalog)).catch(() => {})
    return () => clearTimeout(noticeTimer.current)
  }, [])

  useEffect(() => {
    async function finishVerification() {
      const token = new URLSearchParams(window.location.hash.slice(1)).get('verify')
      if (token === null) return
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      try {
        await api('auth/verify', { token })
        setModal({ type: 'account', mode: 'login', message: 'E-posta adresin doğrulandı. Şimdi giriş yapabilirsin.' })
      } catch (error) {
        setModal({ type: 'account', mode: 'login', message: error.message })
      }
    }
    window.addEventListener('hashchange', finishVerification)
    finishVerification()
    return () => window.removeEventListener('hashchange', finishVerification)
  }, [])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    async function refresh() {
      if (document.hidden) return
      try {
        const items = await api('activity')
        if (active) { setActivity(items); setUnread(items.filter((item) => !item.read).length) }
      } catch { /* Existing notifications remain visible during a temporary connection failure. */ }
    }
    const timer = setInterval(refresh, 25_000)
    return () => { active = false; clearInterval(timer) }
  }, [user])

  useEffect(() => {
    if (loadState !== 'ready' || processedOAuth.current) return
    const url = new URL(window.location.href)
    const status = url.searchParams.get('oauth')
    if (!status) return
    processedOAuth.current = true
    url.searchParams.delete('oauth')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    if (status === 'signed_in' || status === 'new_account') {
      if (user && status === 'new_account' && !sharedTarget(url.search, url.pathname)) setModal({ type: 'profile', message: 'Hesabın hazır. İstersen profil bilgilerini tamamla.' })
      else if (user) showNotice('Giriş yapıldı.')
      return
    }
    const message = Object.hasOwn(oauthMessages, status) ? oauthMessages[status] : oauthMessages.failed
    if (user) setModal({ type: 'profile', message })
    else askLogin('login', message)
  }, [loadState, user])

  useEffect(() => {
    const target = sharedTarget(window.location.search, window.location.pathname)
    if (!target || loadState !== 'ready') return
    const { id, type } = target
    const visit = `${user?.id || 'guest'}:${type}:${id}`
    if (openedSharedLink.current === visit) return
    openedSharedLink.current = visit
    const publicPath = window.location.pathname === page?.item?.path
    if (!publicPath) setView(type === 'route' ? 'routes' : 'explore')
    if (!user) {
      if (publicPath) return
      setModal((current) => current?.type === 'account' ? current : { type: 'account', mode: 'login',
        message: type === 'route' ? 'Paylaşılan rotayı açmak için giriş yap.' : 'Paylaşılan yeri açmak için giriş yap.' })
      return
    }
    const shared = (type === 'route' ? routes : places).find((item) => item.id === id)
    if (shared) openItem(type, shared)
    else showNotice(type === 'route' ? 'Paylaşılan rota bulunamadı.' : 'Paylaşılan yer bulunamadı.', true)
  }, [loadState, routes, places, user])

  function showNotice(message, error = false) {
    clearTimeout(noticeTimer.current)
    setNotice({ message, error })
    noticeTimer.current = setTimeout(() => setNotice(null), 4000)
  }

  function askLogin(mode = 'login', message = '') { setModal({ type: 'account', mode, message }) }

  function toggleFavorite(id) {
    if (!user) { askLogin('login', 'Yerleri favorilerine kaydetmek için giriş yap.'); return }
    const next = new Set(favorites)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    try {
      localStorage.setItem(favoriteKey(user.id), JSON.stringify([...next]))
      showNotice(next.has(id) ? 'Favorilere eklendi.' : 'Favorilerden çıkarıldı.')
    } catch {
      showNotice('Favori yalnızca bu oturum için güncellendi.')
    }
    setFavorites(next)
  }

  function navigate(next) {
    if (next === 'saved' && !user) { askLogin(); return }
    setView(next)
    setCategory('all')
    setQuery('')
    setInput('')
    if (window.location.pathname !== '/') {
      window.history.replaceState(null, '', next === 'routes' ? '/rotalar' : '/')
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function search(value) {
    setCategory('all')
    setQuery(value.trim())
    results.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  function openAdd(type, routeId = slides[currentSlide]?.id || routes[0]?.id) {
    if (!user) { askLogin('login', 'Rota veya keşif yeri paylaşmak için giriş yap.'); return }
    setModal({ type: 'publish', kind: type, routeId })
  }

  function updateItem(type, item) {
    const key = collection(type)
    setCatalog((current) => {
      const matched = current[key].some((entry) => entry.id === item.id)
      const { notes, ...stored } = item
      return { ...current, [key]: matched ? current[key].map((entry) => entry.id === item.id ? { ...entry, ...stored } : entry) : [...current[key], stored] }
    })
    setModal((current) => current?.type === type && current.item.id === item.id ? { ...current, item: { ...current.item, ...item } } : current)
  }

  function openItem(type, item) {
    if (!user || item.preview) { askLogin('login', guestMessage); return }
    setModal({ type, item })
    api(`${collection(type)}/${item.id}/view`, {}).then((updated) => updateItem(type, updated)).catch((error) => showNotice(error.message, true))
  }

  async function like(type, item) {
    setLiking(true)
    try {
      updateItem(type, await api(`${collection(type)}/${item.id}/like`, { liked: !item.liked }))
    } catch (error) {
      showNotice(error.message, true)
    } finally {
      setLiking(false)
    }
  }

  function published(type, item) {
    if (item.moderationStatus === 'pending') {
      setModal(null)
      showNotice('Paylaşımın inceleme sırasına alındı.')
      return
    }
    if (view === 'admin') setAdminRevision((current) => current + 1)
    updateItem(type, item)
    openItem(type, item)
    showNotice(type === 'route' ? 'Rota yayımlandı.' : 'Yer rotaya eklendi.')
  }

  async function openActivity() {
    setActivityLoading(true)
    setActivityError('')
    setModal({ type: 'activity' })
    try {
      const items = await api('activity')
      setActivity(items)
      setUnread(items.filter((item) => !item.read).length)
    } catch (error) {
      setActivityError(error.message)
    } finally {
      setActivityLoading(false)
    }
  }

  async function readActivity() {
    try {
      await api('activity', {})
      setActivity((items) => items.map((item) => ({ ...item, read: true })))
      setUnread(0)
    } catch (error) {
      setActivityError(error.message)
    }
  }

  async function logout() {
    try {
      await api('auth/logout', {})
      const url = new URL(window.location.href)
      url.searchParams.delete('rota')
      url.searchParams.delete('yer')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
      openedSharedLink.current = ''
      setCatalog(initialCatalog)
      setFavorites(new Set())
      setActivity([])
      setModal(null)
      navigate('explore')
      await loadCatalog()
    } catch (error) {
      showNotice(error.message, true)
    }
  }

  const visiblePlaces = places.filter((place) => {
    if (view === 'saved' && !favorites.has(place.id)) return false
    if (category !== 'all' && place.category !== category) return false
    const searchable = [place.name, place.location, place.description, categoryOf(place).name, categoryOf(place).singular, routeOf(place)?.name].join(' ')
    return matchesSearch(searchable, query)
  })
  const closeModal = () => setModal(null)
  const detail = modal?.item
  const isRoute = modal?.type === 'route'

  return <>
    <header className="site-header">
      <div className="shell header-inner">
        <button className="brand" aria-label="Rota ana sayfa" onClick={() => navigate('explore')}><span className="brand-mark"><Icon name="logo" size={22} /></span>{siteName === 'Rota' ? 'rota' : siteName}<span className="brand-dot">.</span></button>
        <nav className="nav" aria-label="Ana menü">
          {tabs.map((tab) => <button key={tab.id} type="button" aria-current={view === tab.id ? 'page' : undefined} className={view === tab.id ? 'active' : ''} onClick={() => navigate(tab.id)}><Icon name={tab.icon} size={18} />{tab.name}</button>)}
        </nav>
        <div className="header-actions">
          {user ? <>
            {user.role && <a className="header-account" href="/yonetim" aria-label="Yönetim paneli" title="Yönetim paneli"><Icon name="grid" size={19} /></a>}
            <button className="header-account bell" aria-label={unread ? `Bildirimler (${unread} okunmadı)` : 'Bildirimler'} onClick={openActivity}><Icon name="bell" size={21} />{unread > 0 && <span className="unread-dot" />}</button>
            <button className="header-account" aria-label="Hesabım" title={user.name} onClick={() => setModal({ type: 'profile' })}><Icon name="user" size={19} /></button>
          </> : <button className="header-account sign-in" onClick={() => askLogin()}><Icon name="user" size={18} />Giriş yap</button>}
          <button className="button primary header-add" onClick={() => openAdd('place')}><Icon name="plus" size={18} />Yer ekle</button>
        </div>
      </div>
    </header>
    <main className="shell main">
      {loadState === 'error' && <p className="load-error" role="status">Rotalar yüklenemedi. <button onClick={() => loadCatalog().catch(() => {})}>Tekrar dene</button></p>}
      {loadState === 'loading' && !routes.length && <p className="loading" role="status">Rotalar yükleniyor…</p>}
      {view === 'explore' && !!slides.length && <Hero routes={slides} index={currentSlide} setIndex={setSlide} onSearch={search} onRoute={(route) => openItem('route', route)} input={input} setInput={setInput} />}
      {view === 'explore' && !slides.length && <header className="public-home-title">
        <h1>Türkiye gezi rotaları</h1><p>{initial.site?.description || 'Gezi duraklarını ve yerel önerileri keşfet.'}</p>
      </header>}
      {view === 'admin' ? (user?.role ? <Suspense fallback={<p className="loading">Yönetim paneli yükleniyor…</p>}>
        <AdminDashboard key={adminRevision} role={user.role} onAddRoute={() => openAdd('route')} onAddPlace={() => openAdd('place')} onRefresh={() => loadCatalog(true).catch(() => {})} />
      </Suspense> : <section className="empty access-panel"><h1>Yönetim paneli</h1>
        <p>{user ? 'Yönetim paneline erişim yetkin yok.' : 'Yönetim panelini yetkili hesabınla aç.'}</p>
        {!user && <button className="button primary" onClick={() => askLogin()}>Yetkili girişi</button>}
      </section>) : view === 'public-page' ? (page?.item ? <article className="public-article">
        <img src={page.item.image} alt="" fetchPriority="high" />
        <div className="public-article-copy">
          <a href="/rotalar" className="text-action"><Icon name="left" size={16} />Rota rehberleri</a>
          <h1>{page.item.name}</h1><p className="detail-location"><Icon name="pin" size={17} />{page.item.location}</p>
          <p>{page.item.summary}</p>
          {page.item.latitude !== undefined && <a className="text-action" href={directions(page.item)} target="_blank" rel="noreferrer">Haritada aç <Icon name="diagonal" size={15} /></a>}
          {page.item.source && <a className="text-action" href={page.item.source} target="_blank" rel="noreferrer">Yer bilgisi kaynağı <Icon name="diagonal" size={15} /></a>}
          {!!page.related.length && <section><h2>Bu rotada</h2><ul>{page.related.map((item) => <li key={item.id}><a href={item.path}>{item.name}</a></li>)}</ul></section>}
          <button className="button primary" onClick={() => {
            const item = (page.item.kind === 'route' ? routes : places).find((entry) => entry.id === page.item.id)
            if (user && item) openItem(page.item.kind, item)
            else askLogin('login', 'Rehber ayrıntısını görmek için giriş yap.')
          }}>{user ? 'Ayrıntıyı aç' : 'Ayrıntı için giriş yap'}</button>
        </div>
      </article> : <section className="empty access-panel"><h1>Sayfa bulunamadı</h1><a className="button secondary" href="/rotalar">Rotaları gör</a></section>) : view === 'routes' ? <section className="route-page">
        <div className="results-head">
          <div><h1>Rotalar</h1><p>Bir rota seç ve üzerindeki gezi duraklarını keşfet.</p></div>
          <button className="button primary" onClick={() => openAdd('route')}><Icon name="plus" size={18} />Rota ekle</button>
        </div>
        <div className="route-grid">
          {routes.map((route) => {
            const Tile = route.preview ? 'a' : 'button'
            return <Tile key={route.id} className="route-tile" {...(route.preview ? { href: `/rotalar/${route.id}` } : { onClick: () => openItem('route', route) })}>
            <img src={route.image} alt="" /><span className="route-tile-shade" />
            <span className="route-tile-copy"><small><Icon name="pin" size={15} />{route.location}</small><strong>{route.name}</strong>
              {!route.preview && <Counts item={route} />}
            </span><Icon name="diagonal" className="tile-arrow" size={20} />
            </Tile>
          })}
        </div>
      </section> : view === 'recommend' ? <RecommendationPage places={places} user={user} favorites={favorites} onFavorite={toggleFavorite}
        onOpen={(item) => openItem('place', item)} onLogin={() => askLogin()} /> : <section className={`results ${view === 'saved' ? 'saved-page' : ''}`} ref={results} aria-labelledby="results-title">
        {view === 'explore' && <div className="filters" role="group" aria-label="Yere göre filtrele">
          {categories.map((item) => <button key={item.id} type="button" aria-pressed={category === item.id} className={category === item.id ? 'selected' : ''} onClick={() => setCategory(item.id)}><Icon name={item.icon} size={18} />{item.name}</button>)}
        </div>}
        <div className="results-head">
          <div>
            {view === 'saved' ? <h1 id="results-title">Favoriler</h1> : <h2 id="results-title">{query ? 'Arama sonuçları' : category === 'all' ? 'Keşfetmeye değer yerler' : categories.find((item) => item.id === category).name}</h2>}
            {view === 'explore' && <p>{query ? `“${query}” için ${visiblePlaces.length} sonuç` : category === 'all' ? 'Bir sonraki rotana ilham verecek duraklar.' : `${visiblePlaces.length} durak`}</p>}
          </div>
          {query ? <button className="text-action" onClick={() => { setQuery(''); setInput('') }}>Aramayı temizle <Icon name="close" size={17} /></button> : view === 'explore' && <button className="text-action" onClick={() => navigate('routes')}>Rotaları gör <Icon name="arrow" size={19} /></button>}
        </div>
        {!!visiblePlaces.length ? <div className="place-grid">
          {visiblePlaces.map((place) => <PlaceCard key={place.id} place={place} saved={favorites.has(place.id)} onFavorite={toggleFavorite} onOpen={(item) => openItem('place', item)} />)}
        </div> : loadState === 'ready' && <div className="empty">
          <Icon name={view === 'saved' ? 'heart' : 'search'} size={30} />
          <h3>{view === 'saved' ? 'Henüz favori yerin yok' : user ? 'Aramana uygun bir yer bulunamadı' : 'Ön izlemede eşleşen yer yok'}</h3>
          {view === 'saved' && <p>Bir yeri favorilerine eklemek için kalbe dokun.</p>}
          <button className="button secondary" onClick={() => navigate('explore')}>{view === 'saved' ? 'Yerleri keşfet' : 'Tüm yerleri gör'}</button>
        </div>}
      </section>}
      {!user && loadState === 'ready' && ['explore', 'routes'].includes(view) && <section className="member-invite">
        <div><h2>Rotanın devamını keşfet</h2><p>{guestMessage}</p></div>
        <button className="button secondary" onClick={() => askLogin('register')}>Ücretsiz üye ol <Icon name="arrow" size={18} /></button>
      </section>}
    </main>
    <footer className="shell footer"><span className="footer-brand"><Icon name="logo" size={17} />{siteName === 'Rota' ? 'rota' : siteName}<span>.</span></span><a href="/rotalar">Rota rehberleri</a></footer>
    {modal?.type === 'account' && <Account key={modal.message || 'account'} initialMode={modal.mode || 'login'} message={modal.message} onClose={closeModal} onLogin={async () => { await loadCatalog(); closeModal(); showNotice('Giriş yapıldı.') }} />}
    {modal?.type === 'profile' && user && <Profile message={modal.message} onClose={closeModal} onLogout={logout}
      onSaved={(name) => setCatalog((current) => ({ ...current, user: { ...current.user, name } }))}
      onTrip={tripRoute ? () => setModal({ type: 'trip', route: tripRoute }) : undefined} />}
    {modal?.type === 'activity' && <Activity items={activity} error={activityError} loading={activityLoading} onClose={closeModal} onRead={readActivity} onOpen={(notification) => {
      const item = catalog[collection(notification.kind)].find((entry) => entry.id === notification.itemId)
      if (item) openItem(notification.kind, item)
    }} />}
    {modal?.type === 'publish' && <PublishForm kind={modal.kind} routes={routes} routeId={modal.routeId} onClose={closeModal} onPublish={(item) => published(modal.kind, item)} />}
    {modal?.type === 'share' && <ShareDialog type={modal.kind} item={modal.shared} onClose={closeModal} />}
    {modal?.type === 'trip' && <TripDialog key={modal.route.id} route={modal.route} stops={routeStops(modal.route, places)} tracker={tracker}
      previousRoute={tripRoute} onOpenPrevious={() => setModal({ type: 'trip', route: tripRoute })} onClose={closeModal} />}
    {detail && <Dialog key={`${modal.type}:${detail.id}`} className="detail-dialog" onClose={closeModal}>
      <img className="detail-image" src={detail.image} alt={detail.alt || detail.name} />
      <div className="dialog-content">
        <p className="detail-location"><Icon name="pin" size={17} />{detail.location}</p>
        <h2 id="dialog-title">{detail.name}</h2>
        <Counts item={detail} />
        <p>{detail.description}</p>
        {detail.example && <p className="detail-note">Bu durak örnek içeriktir. Görsel temsilidir.</p>}
        {detail.source && <p className="detail-note">Rehber kaydı. Fotoğraf temsilidir. <a href={detail.source} target="_blank" rel="noreferrer">Yer bilgisi kaynağı <Icon name="diagonal" size={13} /></a></p>}
        <div className="detail-actions">
          {isRoute && <button className="button primary" onClick={() => setModal({ type: 'trip', route: detail })}><Icon name="route" size={18} />{tripRoute?.id === detail.id ? 'Gezi kaydını aç' : 'Rotayı takip et'}</button>}
          <button className="button secondary" onClick={() => setModal({ type: 'share', kind: modal.type, shared: detail })}><Icon name="share" size={17} />Paylaş</button>
          <button className={`button secondary like-button ${detail.liked ? 'is-saved' : ''}`} disabled={liking} aria-pressed={detail.liked} onClick={() => like(modal.type, detail)}><Icon name="heart" size={18} />{detail.liked ? 'Beğenildi' : 'Beğen'}</button>
          {!detail.example && <a className="button secondary" target="_blank" rel="noreferrer" href={directions(detail, !isRoute)}><Icon name="logo" size={17} />Yol tarifi</a>}
          {!isRoute && routeOf(detail) && <button className="button secondary" onClick={() => openItem('route', routeOf(detail))}><Icon name="route" size={18} />{routeOf(detail).name}</button>}
        </div>
        {isRoute && <>
          <section className="route-stops" aria-labelledby="stops-heading">
            <h3 id="stops-heading">Rota durakları</h3>
            <ol className="stops">
              {(detail.itinerary || []).map((stop) => <li key={stop.id}><a className="planned-stop" target="_blank" rel="noreferrer" href={directions(stop, true)}><Icon name="pin" size={17} /><span><strong>{stop.name}</strong><small>{stop.location}</small></span><Icon name="diagonal" size={16} /></a></li>)}
              {places.filter((place) => place.routeId === detail.id).map((place) => <li key={place.id}>
                <button onClick={() => openItem('place', place)}><img src={place.image} alt="" /><span><strong>{place.name}</strong><small>{categoryOf(place).singular}{place.example && ' · Örnek durak'}{place.optional && ' · Alternatif durak'}</small></span><Icon name="right" size={18} /></button>
              </li>)}
            </ol>
            <button className="button primary" onClick={() => openAdd('place', detail.id)}><Icon name="plus" size={19} />Rotaya yer ekle</button>
          </section>
          <VisitorNotes notes={detail.notes || []} onSubmit={async (body) => updateItem('route', await api(`routes/${detail.id}/notes`, { body }))} />
        </>}
      </div>
    </Dialog>}
    {tripRoute && !modal && tracker.journey.status !== 'finished' && <button className="trip-dock" onClick={() => setModal({ type: 'trip', route: tripRoute })}><Icon name="route" size={19} /><span>{tracker.journey.status === 'tracking' ? 'Gezi kaydı açık' : 'Geziye dön'}</span></button>}
    <div className="notice-region" role="status">{notice && <span className="notice"><Icon name={notice.error ? 'close' : 'check'} size={19} />{notice.message}</span>}</div>
  </>
}
