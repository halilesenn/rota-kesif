import React, { useEffect, useState } from 'react'
import { api } from './api.js'
import { Icon } from './icons.jsx'
import { Dialog } from './ui.jsx'
import { ResidenceFields } from './regions.jsx'
import { sharedPath, sharedTarget, socialLinks } from './share.js'

const providers = [{ id: 'google', name: 'Google' }, { id: 'apple', name: 'Apple' }]
const emptyResidence = { provinceId: null, districtId: null }
const returnPath = () => window.location.pathname === '/yonetim' ? '/yonetim' : sharedPath(sharedTarget(window.location.search, window.location.pathname))

function SocialAuthButtons({ link = false, connected = [], disabled, onError }) {
  const [settings, setSettings] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    let current = true
    api('auth/providers').then((value) => { if (current) setSettings(value) })
      .catch(() => { if (current) setLoadError(true) })
    return () => { current = false }
  }, [])

  async function start(provider) {
    setStarting(true)
    onError('')
    try {
      const result = await api(`auth/${provider}/start`, { link, returnTo: returnPath() })
      window.location.assign(result.url)
    } catch (error) {
      onError(error.message)
      setStarting(false)
    }
  }

  return <section className="social-auth" aria-label={link ? 'Bağlı hesaplar' : 'Sosyal hesapla giriş'}>
    {link && <h3>Bağlı hesaplar</h3>}
    <div className="social-auth-buttons">
      {providers.map(({ id, name }) => {
        const alreadyConnected = connected.includes(id)
        return <button className="button secondary provider-button" type="button" key={id}
          disabled={disabled || starting || alreadyConnected || !settings?.[id]} onClick={() => start(id)}>
          <Icon name={alreadyConnected ? 'check' : 'user'} size={17} />
          {alreadyConnected ? `${name} bağlı` : link ? `${name} hesabını bağla` : `${name} ile giriş yap`}
        </button>
      })}
    </div>
    {loadError && <p className="form-hint">Giriş seçenekleri yüklenemedi. Pencereyi kapatıp yeniden açabilirsin.</p>}
    {settings && providers.some(({ id }) => !connected.includes(id) && !settings[id]) && <p className="form-hint">Devre dışı görünen giriş yöntemleri için sunucu ayarları gerekiyor.</p>}
  </section>
}

function PhoneField({ phone }) {
  return <label>Telefon numarası (isteğe bağlı)
    <input type="tel" name="phone" autoComplete="tel" inputMode="tel" maxLength="32" placeholder="+90 5XX XXX XX XX" defaultValue={phone} />
  </label>
}

export function Account({ initialMode, message, onLogin, onClose }) {
  const [mode, setMode] = useState(initialMode)
  const [feedback, setFeedback] = useState(message || '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [residence, setResidence] = useState(emptyResidence)
  const isRegister = mode === 'register'

  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setPending(true)
    try {
      await api(`auth/${mode}`, isRegister ? { ...body, ...residence, returnTo: returnPath() } : body)
      if (isRegister) {
        setFeedback('Yeni hesabın için e-posta kutundaki doğrulama bağlantısını aç. Bağlantı 24 saat geçerli.')
        setMode('login')
      } else {
        await onLogin()
      }
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <Dialog onClose={() => { if (!pending) onClose() }}>
    <div className="dialog-content">
      <h2 id="dialog-title">{isRegister ? 'Üye ol' : 'Giriş yap'}</h2>
      <p>{feedback || 'Rotaların tüm duraklarını görmek, keşif paylaşmak ve ziyaretçi notu eklemek için hesabına giriş yap.'}</p>
      <SocialAuthButtons disabled={pending} onError={setError} />
      <form className="add-form" onSubmit={submit}>
        {isRegister && <label>Görünen ad<input name="name" autoComplete="nickname" minLength="2" maxLength="50" required /></label>}
        <label>E-posta<input name="email" type="email" autoComplete="email" maxLength="254" required /></label>
        <label>Şifre<input key={mode} name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength="12" maxLength="128" required />{isRegister && <small>En az 12 karakter kullan.</small>}</label>
        {isRegister && <>
          <PhoneField />
          <ResidenceFields {...residence} onSelect={setResidence} disabled={pending} />
          <small>Telefon, il ve ilçe isteğe bağlıdır. Bu bilgiler profilinde gizli kalır.</small>
        </>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <button className="button primary publish" disabled={pending}>{pending ? 'İşlem sürüyor…' : isRegister ? 'Doğrulama e-postası gönder' : 'Giriş yap'}</button>
        <button type="button" className="text-action centered" disabled={pending} onClick={() => {
          setError('')
          setFeedback('')
          setResidence(emptyResidence)
          setMode(isRegister ? 'login' : 'register')
        }}>{isRegister ? 'Zaten hesabım var' : 'Hesabım yok, üye ol'}</button>
      </form>
    </div>
  </Dialog>
}

export function Profile({ onClose, onLogout, onSaved, onTrip, message }) {
  const [profile, setProfile] = useState(null)
  const [residence, setResidence] = useState(emptyResidence)
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState(message || '')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let current = true
    api('auth/profile').then((data) => {
      if (current) {
        setProfile(data)
        setResidence({ provinceId: data.provinceId, districtId: data.districtId })
      }
    }).catch((failure) => { if (current) setError(failure.message) })
    return () => { current = false }
  }, [retry])

  async function save(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setStatus('')
    setError('')
    try {
      const data = await api('auth/profile', { ...fields, ...residence })
      setProfile(data)
      setStatus('Profilin güncellendi.')
      onSaved(data.name)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <Dialog onClose={() => { if (!pending) onClose() }}>
    <div className="dialog-content">
      <h2 id="dialog-title">Hesabım</h2>
      {profile && <>
        <p>{profile.email}</p>
        <form className="add-form" onSubmit={save}>
          <label>Görünen ad<input name="name" defaultValue={profile.name} minLength="2" maxLength="50" autoComplete="nickname" required /></label>
          <PhoneField phone={profile.phone} />
          <ResidenceFields {...residence} onSelect={setResidence} disabled={pending} />
          <small>Telefon, il ve ilçe bilgilerini yalnızca sen görebilirsin.</small>
          <button className="button primary publish" disabled={pending}>{pending ? 'Kaydediliyor…' : 'Profili kaydet'}</button>
        </form>
        <SocialAuthButtons link connected={profile.connections} disabled={pending} onError={setError} />
      </>}
      {!profile && !error && <p role="status">Profil yükleniyor…</p>}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
      {!profile && error && <button className="button secondary" onClick={() => { setError(''); setRetry((value) => value + 1) }}>Tekrar dene</button>}
      <div className="detail-actions profile-actions">
        {onTrip && <button className="button secondary" disabled={pending} onClick={onTrip}>Son gezim</button>}
        <button className="button secondary" disabled={pending} onClick={onLogout}>Çıkış yap</button>
      </div>
    </div>
  </Dialog>
}

export function ShareDialog({ type, item, onClose }) {
  const [message, setMessage] = useState('')
  const url = new URL(sharedPath({ type, id: item.id }), window.location.origin).href
  const links = socialLinks(url, item.name)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Bağlantı kopyalandı.')
    } catch {
      setMessage('Bağlantıyı aşağıdaki alandan seçip kopyalayabilirsin.')
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ title: item.name, url })
    } catch (error) {
      if (error.name !== 'AbortError') setMessage('Paylaşım menüsü açılamadı. Bağlantıyı kopyalayabilirsin.')
    }
  }

  return <Dialog onClose={onClose}>
    <div className="dialog-content">
      <h2 id="dialog-title">{type === 'route' ? 'Rotayı paylaş' : 'Yeri paylaş'}</h2>
      <p>{item.name}</p>
      <div className="share-grid">
        {links.map((link) => <a key={link.name} className="button secondary" href={link.url} target="_blank" rel="noreferrer">{link.name}<Icon name="diagonal" size={15} /></a>)}
        {typeof navigator.share === 'function' && <button className="button secondary" onClick={nativeShare}><Icon name="share" size={16} />Diğer uygulamalar</button>}
      </div>
      <label className="reel-title share-url">Bağlantı<input readOnly value={url} onFocus={(event) => event.target.select()} /></label>
      <button className="button primary" onClick={copy}>Bağlantıyı kopyala</button>
      {local && <p className="form-hint">Bu ön izleme adresini yalnızca bu cihaz açabilir. Dışarıda paylaşmak için sitenin yayın adresini kullan.</p>}
      {message && <p role="status">{message}</p>}
    </div>
  </Dialog>
}

export function VisitorNotes({ notes, onSubmit }) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      await onSubmit(text)
      setText('')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setPending(false)
    }
  }

  return <section className="visitor-notes" aria-labelledby="notes-heading">
    <h3 id="notes-heading">Ziyaretçi notları</h3>
    {notes.length ? <ul>{notes.map((note) => <li key={note.id}><strong>{note.author}</strong><p>{note.body}</p></li>)}</ul> : <p>İlk ziyaretçi notunu sen paylaş.</p>}
    <form className="add-form" onSubmit={submit}>
      <label>Notun<textarea rows="2" maxLength="500" required value={text} onChange={(event) => setText(event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button secondary" disabled={pending || !text.trim()}>{pending ? 'Paylaşılıyor…' : 'Notu paylaş'}</button>
    </form>
  </section>
}

export function Activity({ items, loading, error, onOpen, onRead, onClose }) {
  return <Dialog onClose={onClose}>
    <div className="dialog-content">
      <h2 id="dialog-title">Bildirimler</h2>
      {loading && <p>Bildirimler yükleniyor…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!loading && !error && !items.length && <p>Henüz beğeni bildirimin yok.</p>}
      {!!items.length && <ul className="activity-list">{items.map((item) => <li key={`${item.kind}:${item.itemId}:${item.actor}:${item.createdAt}`}>
        <button onClick={() => onOpen(item)}><Icon name="heart" size={18} /><span><strong>{item.actor}</strong>, {item.itemName} paylaşımını beğendi.</span>{!item.read && <span className="unread-dot" aria-label="Okunmadı" />}</button>
      </li>)}</ul>}
      {items.some((item) => !item.read) && <button className="button secondary" onClick={onRead}>Tümünü okundu işaretle</button>}
    </div>
  </Dialog>
}
