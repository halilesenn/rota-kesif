import React, { useState } from 'react'
import { experiences } from './catalog.js'
import { Icon } from './icons.jsx'
import { RegionPicker } from './regions.jsx'
import { PlaceCard } from './ui.jsx'

const normalize = (value = '') => value.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i')
const ignore = new Set(['en', 'iyi', 'cok', 'begeni', 'begenilen', 'alan', 'icin', 'nerede', 've', 'bir', 'oner', 'oneri', 'onerisi', 'yapilmali', 'yapilir', 'sevilen'])

export function matchesSearch(text, input) {
  const searchable = normalize(text)
  const words = normalize(input).replace(/['’]/g, '').match(/[a-z0-9]+/g) || []
  return words.filter((word) => !ignore.has(word)).every((word) => {
    if (searchable.includes(word)) return true
    const stem = word.length > 5 ? word.replace(/(?:daki|deki|taki|teki|nda|nde|da|de|ta|te|si|su)$/, '') : word
    return stem !== word && stem.length >= 4 && searchable.includes(stem)
  })
}

export function placeExperiences(place) {
  const notes = normalize(place.description)
  return [...new Set([
    ...(place.tags || []),
    ...(place.category === 'stay' ? ['stay'] : []),
    ...(/\bkahvalt/.test(notes) ? ['breakfast'] : []),
    ...(/\b(?:doga|orman|tabiat|yesillik)/.test(notes) ? ['nature'] : []),
    ...(/\b(?:manzara|seyir|gun batimi)/.test(notes) ? ['view'] : []),
    ...(/\baksam yemeg/.test(notes) ? ['dinner'] : []),
  ])]
}

function matchesRegion(place, region) {
  return Object.entries(region).every(([key, value]) => {
    if (!value) return true
    if (place.region?.[key]) return normalize(place.region[key]) === normalize(value)
    return normalize(place.location).includes(normalize(value))
  })
}

export function RecommendationPage({ places, user, favorites, onFavorite, onOpen, onLogin }) {
  const [region, setRegion] = useState({})
  const [regionKey, setRegionKey] = useState(0)
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState('likes')
  const choices = places.filter((place) => !place.example && matchesRegion(place, region))
    .map((place) => ({ place, tags: placeExperiences(place) }))
    .filter((item) => (!tag || item.tags.includes(tag)) && matchesSearch(
      [item.place.name, item.place.location, item.place.description,
        ...item.tags.map((id) => experiences.find((experience) => experience.id === id)?.name),
        item.tags.includes('stay') ? 'otel konaklama gece akşam' : '',
      ].join(' '), query,
    ))
    .sort(({ place: a }, { place: b }) => (sort === 'likes' ? b.likes - a.likes || b.views - a.views : b.views - a.views || b.likes - a.likes)
      || a.name.localeCompare(b.name, 'tr'))
  const hasLikes = choices.some(({ place }) => place.likes > 0)
  const chosen = experiences.find((item) => item.id === tag)
  const picked = new Set()
  const dayPlan = [
    { time: 'Sabah', label: 'Kahvaltı', test: ({ tags }) => tags.includes('breakfast') },
    { time: 'Öğleden sonra', label: 'Doğa ve manzara', test: ({ place, tags }) => place.category === 'visit' && (tags.includes('nature') || tags.includes('view')) },
    { time: 'Akşam', label: 'Konaklama', test: ({ place }) => place.category === 'stay' },
  ].flatMap(({ time, label, test }) => {
    const choice = choices.find((item) => !picked.has(item.place.id) && test(item))
    if (!choice) return []
    picked.add(choice.place.id)
    return [{ time, label, place: choice.place }]
  })

  function clearRegion() {
    setRegion({})
    setRegionKey((current) => current + 1)
  }

  return <section className="recommend-page" aria-labelledby="recommend-title">
    <div className="recommend-head">
      <div>
        <h1 id="recommend-title">Nereye, ne için?</h1>
        <p>Sabah kahvaltısından doğada konaklamaya, aradığın deneyime göre durak bul.</p>
      </div>
      <button className="button secondary" onClick={() => { clearRegion(); setQuery('Sapanca'); setTag('') }}><Icon name="pin" size={17} />Sapanca seçkisi</button>
    </div>
    <div className="recommend-filters">
      <label className="recommend-query">Yer veya deneyim ara<input type="search" placeholder="Örn. Sapanca’da kahvaltı" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <RegionPicker key={regionKey} mode="filter" onChange={setRegion} />
      <div className="filters recommend-tags" role="group" aria-label="Deneyim">
        <button className={!tag ? 'selected' : ''} aria-pressed={!tag} onClick={() => setTag('')}>Tüm deneyimler</button>
        {experiences.map((item) => <button key={item.id} className={tag === item.id ? 'selected' : ''} aria-pressed={tag === item.id} onClick={() => setTag(item.id)}><Icon name={item.icon} size={17} />{item.name}</button>)}
      </div>
    </div>
    {!user ? <div className="empty recommendation-empty"><Icon name="compass" size={30} /><h3>Bölge önerilerini aç</h3><p>Topluluk beğenilerini ve tam rehber seçkisini görmek için giriş yap.</p><button className="button primary" onClick={onLogin}>Giriş yap</button></div> : <>
      {!tag && (region.district || query.trim()) && dayPlan.length > 1 && <section className="day-plan" aria-labelledby="day-plan-title">
        <h2 id="day-plan-title">Bir günlük gezi önerisi</h2>
        <ol>{dayPlan.map(({ time, label, place }) => <li key={place.id}><button onClick={() => onOpen(place)}>
          <span className="day-time">{time}</span><strong>{place.name}</strong><small>{label} · {place.likes} beğeni</small>
          <Icon name="diagonal" size={16} />
        </button></li>)}</ol>
      </section>}
      <div className="recommend-summary">
        <div><h2>{chosen?.name || 'Önerilen duraklar'}</h2><p>{choices.length} durak{chosen && ` · Plan zamanı: ${chosen.suggestion}`}{choices.length > 0 && !hasLikes && ' · Henüz beğeni yok'}</p></div>
        <label>Sırala<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="likes">En çok beğenilen</option><option value="views">En çok görüntülenen</option></select></label>
      </div>
      {!!choices.length ? <div className="place-grid">{choices.map(({ place, tags }) => <div className="recommend-card" key={place.id}>
        <PlaceCard place={place} saved={favorites.has(place.id)} onFavorite={onFavorite} onOpen={onOpen} />
        <div className="recommend-card-tags">{tags.map((id) => {
          const item = experiences.find((tagItem) => tagItem.id === id)
          return item && <span key={id}><Icon name={item.icon} size={14} />{item.name}</span>
        })}</div>
      </div>)}</div> : <div className="empty recommendation-empty"><Icon name="search" size={28} /><h3>Bu seçimle eşleşen durak yok</h3><p>İlçe veya deneyim filtresini değiştirerek tekrar bak.</p><button className="button secondary" onClick={() => { clearRegion(); setQuery(''); setTag('') }}>Filtreleri temizle</button></div>}
    </>}
  </section>
}
