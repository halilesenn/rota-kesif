import React, { useEffect, useRef, useState } from 'react'
import { categories, experiences } from './catalog.js'
import { Icon } from './icons.jsx'
import { api } from './api.js'
import { RegionPicker } from './regions.jsx'

const categoryOf = (place) => categories.find((category) => category.id === place.category)

function Counts({ item }) {
  return <span className="counts">
    <span><Icon name="heart" size={15} />{item.likes} beğeni</span>
    <span><Icon name="eye" size={16} />{item.views} görüntüleme</span>
  </span>
}

function Hero({ routes, index, setIndex, onSearch, onRoute, input, setInput }) {
  const route = routes[index]
  const step = (direction) => setIndex((index + direction + routes.length) % routes.length)

  return (
    <section className="hero" aria-label="Öne çıkan rotalar">
      <img key={route.id} className="hero-image" src={route.image} alt={route.alt} fetchPriority="high" />
      <div className="hero-shade" />
      <div className="hero-content">
        <button className="hero-location" onClick={() => onRoute(route)}><Icon name="pin" size={15} />{route.location}</button>
        <div className="hero-copy" key={route.id}>
          <h1>{route.title}</h1>
          <p>{route.tagline}</p>
        </div>
        <form className="hero-search" role="search" onSubmit={(event) => { event.preventDefault(); onSearch(input) }}>
          <Icon name="search" size={21} />
          <input type="search" aria-label="Yer veya şehir ara" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Bir yer veya şehir ara" />
          <button className="button primary" type="submit">Keşfet<Icon name="arrow" size={17} /></button>
        </form>
      </div>
      <div className="hero-controls">
        <div className="indicators">
          {routes.map((item, position) => <button key={item.id} type="button" className={position === index ? 'current' : ''} aria-current={position === index ? 'true' : undefined} aria-label={item.name} onClick={() => setIndex(position)} />)}
        </div>
        <button className="slide-button" aria-label="Önceki rota" onClick={() => step(-1)}><Icon name="left" size={19} /></button>
        <button className="slide-button" aria-label="Sonraki rota" onClick={() => step(1)}><Icon name="right" size={19} /></button>
      </div>
    </section>
  )
}

function PlaceCard({ place, saved, onFavorite, onOpen }) {
  const category = categoryOf(place)
  return (
    <article className="place-card">
      <div className="card-media">
        <button className="card-hit" onClick={() => onOpen(place)} aria-label={`${place.name} ayrıntılarını aç`}>
          <img src={place.image} alt="" loading="lazy" />
        </button>
        <span className={`category-label category-${category.id}`}><Icon name={category.icon} size={14} />{category.singular}</span>
        <button type="button" className={`favorite ${saved ? 'is-saved' : ''}`} aria-pressed={saved} aria-label={`${place.name}: ${saved ? 'favorilerden çıkar' : 'favorilere ekle'}`} onClick={() => onFavorite(place.id)}><Icon name="heart" size={19} /></button>
      </div>
      <div className="card-body">
        <div>
          <h3><button onClick={() => onOpen(place)}>{place.name}</button></h3>
          <p><Icon name="pin" size={15} />{place.location}</p>
        </div>
        <button className="card-arrow" onClick={() => onOpen(place)} aria-label={`${place.name} bilgilerini göster`}><Icon name="diagonal" size={17} /></button>
      </div>
      <div className="card-meta">
        {(place.example || place.community || place.source) && <span className="card-note">{place.example ? 'Örnek durak' : place.source ? 'Rehber kaydı' : 'Topluluk keşfi'}</span>}
        {!place.preview && <Counts item={place} />}
      </div>
    </article>
  )
}

function Dialog({ children, onClose, className = '' }) {
  const dialog = useRef(null)

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <dialog ref={dialog} className={`dialog ${className}`} aria-labelledby="dialog-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="dialog-inner">
        <button type="button" className="dialog-close" aria-label="Pencereyi kapat" onClick={onClose}><Icon name="close" /></button>
        {children}
      </div>
    </dialog>
  )
}

async function preparePhoto(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('JPG, PNG veya WebP biçiminde bir fotoğraf seç.')
  }
  if (file.size > 15 * 1024 * 1024) throw new Error('En fazla 15 MB boyutunda bir fotoğraf seç.')

  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Fotoğraf okunamadı. Başka bir dosya seç.') })
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d', { alpha: false })
    context.fillStyle = '#faf8f5'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const photo = canvas.toDataURL('image/jpeg', 0.83)
    return photo.length < 1_600_000 ? photo : canvas.toDataURL('image/jpeg', 0.65)
  } finally {
    bitmap.close()
  }
}

function PublishForm({ kind, routes, routeId, onPublish, onClose }) {
  const [photo, setPhoto] = useState('')
  const [error, setError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [coordinates, setCoordinates] = useState(null)
  const [locating, setLocating] = useState(false)
  const [region, setRegion] = useState({})
  const [stopIds, setStopIds] = useState([])
  const nextStopId = useRef(1)
  const isRoute = kind === 'route'

  async function selectPhoto(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setPreparing(true)
    setError('')
    setPhoto('')
    try {
      setPhoto(await preparePhoto(file))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPreparing(false)
    }
  }

  function locate() {
    setError('')
    if (!navigator.geolocation || !window.isSecureContext) {
      setError('Telefon konumu için bu sayfayı HTTPS üzerinden aç.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setCoordinates({ latitude: coords.latitude, longitude: coords.longitude })
      setLocating(false)
    }, ({ code }) => {
      setLocating(false)
      setError(code === 1 ? 'Konum izni verilmedi. Tarayıcı ayarlarından izin verebilir veya adresi yazabilirsin.' : 'Konum alınamadı. Tekrar dene veya adresi yaz.')
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 12_000 })
  }

  async function publish(event) {
    event.preventDefault()
    if (!photo) { setError('Yayımlamak için bir fotoğraf ekle.'); return }
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    const regionValues = Object.fromEntries(Object.entries(region).map(([key, value]) => [key, value.trim()]))
    if (Object.values(regionValues).some(Boolean) && (!regionValues.province || !regionValues.district)) {
      setError('Bölge bilgisi için hem il hem ilçe seç veya yaz.')
      return
    }
    const location = fields.location.trim()
    if (!location && !regionValues.province) {
      setError('Bir il ve ilçe seç veya adres yaz.')
      return
    }
    const itinerary = stopIds.map((id) => ({ name: fields[`stop-name-${id}`], location: fields[`stop-address-${id}`] }))
    const tags = new FormData(event.currentTarget).getAll('experience')
    setSaving(true)
    setError('')
    try {
      onPublish(await api(isRoute ? 'routes' : 'places', {
        name: fields.name, description: fields.description, routeId: fields.routeId, category: fields.category,
        location, region: regionValues.province ? regionValues : null, itinerary, tags, photo, ...coordinates,
      }))
    } catch (failure) {
      setError(failure instanceof TypeError ? 'Sunucuya ulaşılamadı. Bağlantını kontrol et ve tekrar dene.' : failure.message)
      setSaving(false)
    }
  }

  function moveStop(index, step) {
    setStopIds((current) => {
      const next = [...current]
      const target = index + step
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  return (
    <Dialog onClose={() => { if (!saving) onClose() }}>
      <div className="dialog-content">
        <h2 id="dialog-title">{isRoute ? 'Rota ekle' : 'Yer ekle'}</h2>
        <p>{isRoute ? 'Bir gezi rotasını fotoğrafıyla paylaş. Daha sonra rotaya durak ekleyebilirsin.' : 'Keşfettiğin bir yeri fotoğrafıyla paylaş ve bir rotaya ekle.'}</p>
        <form className="add-form" onSubmit={publish}>
          <label className="photo-input">
            {photo ? <img src={photo} alt="Yüklenecek fotoğrafın önizlemesi" /> : <Icon name="camera" size={24} />}
            <span>{preparing ? 'Fotoğraf hazırlanıyor…' : photo ? 'Fotoğrafı değiştir' : 'Fotoğraf seç'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Fotoğraf" onChange={selectPhoto} disabled={saving || preparing} />
          </label>
          {!isRoute && <div className="form-row">
            <label><span id="publish-route-label">Rota</span><select name="routeId" aria-labelledby="publish-route-label" required defaultValue={routeId}>{routes.map((route) => <option value={route.id} key={route.id}>{route.name}</option>)}</select></label>
            <label><span id="publish-category-label">Kategori</span><select name="category" aria-labelledby="publish-category-label" required defaultValue=""><option value="" disabled>Kategori seç</option>{categories.slice(1).map((category) => <option value={category.id} key={category.id}>{category.singular}</option>)}</select></label>
          </div>}
          <label>{isRoute ? 'Rota adı' : 'Yer adı'}<input name="name" required maxLength="80" /></label>
          <fieldset className="form-section"><legend>Bölge</legend><RegionPicker onChange={setRegion} /></fieldset>
          <label>Adres veya bölge<input name="location" placeholder="Örn. Göl kıyısı, İstasyon Caddesi" maxLength="100" /></label>
          <div className="geo-field">
            <button type="button" className="button secondary" onClick={locate} disabled={locating || saving}><Icon name={coordinates ? 'check' : 'pin'} size={17} />{locating ? 'Konum alınıyor…' : coordinates ? 'Telefon konumunu güncelle' : 'Telefon konumumu kullan'}</button>
            {coordinates && <button type="button" className="text-action" onClick={() => setCoordinates(null)} disabled={saving}>Konumu kaldır</button>}
            <small>{coordinates ? `Rota üyeleriyle paylaşılacak: ${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)}` : 'İsteğe bağlı. Paylaşılan koordinatlar yol tarifi için kullanılır.'}</small>
          </div>
          <label>Açıklama<textarea name="description" rows="3" required maxLength="600" /></label>
          {isRoute ? <fieldset className="form-section">
            <legend>Planlanan duraklar</legend>
            <p className="form-hint">Durakları gezi sırasına göre ekle. Paylaştıktan sonra rotaya fotoğraflı keşifler de ekleyebilirsin.</p>
            <div className="plan-editor">{stopIds.map((id, index) => <div className="plan-row" key={id}>
              <div className="plan-row-head"><strong>{index + 1}. durak</strong><span>
                <button type="button" className="mini-button" aria-label={`${index + 1}. durağı yukarı taşı`} disabled={index === 0} onClick={() => moveStop(index, -1)}>↑</button>
                <button type="button" className="mini-button" aria-label={`${index + 1}. durağı aşağı taşı`} disabled={index === stopIds.length - 1} onClick={() => moveStop(index, 1)}>↓</button>
                <button type="button" className="mini-button" aria-label={`${index + 1}. durağı kaldır`} onClick={() => setStopIds((items) => items.filter((item) => item !== id))}><Icon name="close" size={15} /></button>
              </span></div>
              <label>Durak adı<input name={`stop-name-${id}`} required maxLength="80" /></label>
              <label>Durak adresi<input name={`stop-address-${id}`} required maxLength="100" /></label>
            </div>)}</div>
            {stopIds.length < 12 && <button type="button" className="button secondary" onClick={() => {
              const id = nextStopId.current++
              setStopIds((items) => [...items, id])
            }}><Icon name="plus" size={16} />Planlı durak ekle</button>}
          </fieldset> : <fieldset className="form-section">
            <legend>Deneyim etiketleri</legend>
            <div className="tag-options">{experiences.map((tag) => <label key={tag.id}><input type="checkbox" name="experience" value={tag.id} />{tag.name}</label>)}</div>
          </fieldset>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button primary publish" type="submit" disabled={preparing || saving || locating}><Icon name="plus" size={18} />{saving ? 'Yayımlanıyor…' : isRoute ? 'Rotayı yayımla' : 'Yeri yayımla'}</button>
        </form>
      </div>
    </Dialog>
  )
}

export { Hero, PlaceCard, Dialog, PublishForm, Counts, categoryOf }
