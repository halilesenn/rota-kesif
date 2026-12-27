import React, { useState } from 'react'
import { api } from './api.js'
import { Icon } from './icons.jsx'
import { Dialog } from './ui.jsx'

export function Account({ initialMode, message, onLogin, onClose }) {
  const [mode, setMode] = useState(initialMode)
  const [feedback, setFeedback] = useState(message || '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const isRegister = mode === 'register'

  async function submit(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    setPending(true)
    try {
      await api(`auth/${mode}`, body)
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
      <form className="add-form" onSubmit={submit}>
        {isRegister && <label>Görünen ad<input name="name" autoComplete="nickname" minLength="2" maxLength="50" required /></label>}
        <label>E-posta<input name="email" type="email" autoComplete="email" maxLength="254" required /></label>
        <label>Şifre<input key={mode} name="password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength="12" maxLength="128" required />{isRegister && <small>En az 12 karakter kullan.</small>}</label>
        {error && <p role="alert" className="form-error">{error}</p>}
        <button className="button primary publish" disabled={pending}>{pending ? 'İşlem sürüyor…' : isRegister ? 'Doğrulama e-postası gönder' : 'Giriş yap'}</button>
        <button type="button" className="text-action centered" disabled={pending} onClick={() => {
          setError('')
          setFeedback('')
          setMode(isRegister ? 'login' : 'register')
        }}>{isRegister ? 'Zaten hesabım var' : 'Hesabım yok, üye ol'}</button>
      </form>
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
