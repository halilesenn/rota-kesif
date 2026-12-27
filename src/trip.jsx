import React, { useEffect, useRef, useState } from 'react'
import { directions } from './api.js'
import { Icon } from './icons.jsx'
import { createReel, reelData, reelDuration } from './reel.js'
import { Dialog } from './ui.jsx'

const formatDistance = (distance) => distance >= 1000
  ? `${(distance / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km`
  : `${Math.round(distance)} m`

function ReelStudio({ route, journey, stops }) {
  const [showTrace, setShowTrace] = useState(true)
  const [hideEdges, setHideEdges] = useState(true)
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const canvas = useRef(null)
  const controller = useRef(null)
  const objectUrl = useRef('')
  const data = reelData(journey, stops, { showTrace, hideEdges })
  const working = progress !== null

  useEffect(() => () => {
    controller.current?.abort()
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
  }, [])

  function clearVideo() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = ''
    setResult(null)
    setMessage('')
    setError('')
  }

  async function generate() {
    clearVideo()
    const request = new AbortController()
    controller.current = request
    setProgress(0)
    try {
      const file = await createReel(canvas.current, { ...route, name: title.trim() || route.name }, journey, data, request.signal, setProgress)
      if (request.signal.aborted) return
      objectUrl.current = URL.createObjectURL(file)
      setResult({ file, url: objectUrl.current })
    } catch (failure) {
      if (!request.signal.aborted) setError(failure.message)
    } finally {
      if (controller.current === request) { controller.current = null; setProgress(null) }
    }
  }

  async function share() {
    setMessage('')
    if (result.file.type !== 'video/mp4') {
      setMessage('Bu tarayıcı WebM üretti. Reels için MP4 destekleyen bir tarayıcıda yeniden oluştur.')
      return
    }
    const files = [result.file]
    try {
      if (!navigator.canShare?.({ files }) || !navigator.share) {
        setMessage('MP4 dosyasını indir. Instagram’da Reels oluştururken galeriden bu videoyu seç.')
        return
      }
      await navigator.share({ files })
      setMessage('Reels oluşturmak için paylaşım menüsünde Instagram’ı seç veya videoyu galerine kaydet.')
    } catch (failure) {
      if (failure.name !== 'AbortError') setMessage('Paylaşım menüsü videoyu açamadı. MP4 dosyasını indirip Instagram’da seçebilirsin.')
    }
  }

  return <section className="reel-studio" aria-labelledby="reel-heading">
    <div className="reel-preview">
      {result ? <video src={result.url} controls playsInline preload="metadata" aria-label="Hazırlanan dikey gezi videosu" /> : <>
        <canvas ref={canvas} hidden={!working} aria-hidden="true" />
        {!working && <div className="reel-poster">
          <img src={route.image} alt="" />
          <div><Icon name="video" size={23} /><span>9:16 · {reelDuration} sn</span><strong>{route.name}</strong></div>
        </div>}
      </>}
    </div>
    <div className="reel-options">
      <h3 id="reel-heading">Reels videosu</h3>
      <p>{data.gps ? 'Kaydedilen güzergâh ve ziyaret işaretlerin animasyona dönüşür.' : 'Ziyaret işaretlerin sırayla animasyona dönüşür. Bu ön izleme bir durak özeti.'}</p>
      <label className="reel-title">Video başlığı<input value={title} maxLength={65} placeholder={route.name} disabled={working} onChange={(event) => { clearVideo(); setTitle(event.target.value) }} /></label>
      {!!journey.points.length && <div className="reel-checks">
        <label><input type="checkbox" checked={showTrace} disabled={working} onChange={(event) => { clearVideo(); setShowTrace(event.target.checked) }} />GPS çizgisini göster</label>
        <label><input type="checkbox" checked={hideEdges} disabled={working || !showTrace} onChange={(event) => { clearVideo(); setHideEdges(event.target.checked) }} />Başlangıç ve bitiş çevresini gizle</label>
      </div>}
      {working && <div className="reel-progress">
        <progress value={progress} max="100" aria-label="Video üretim durumu" />
        <span aria-hidden="true">Video hazırlanıyor… %{progress}</span>
        <button type="button" className="text-action" onClick={() => { controller.current?.abort(); setProgress(null) }}>İptal et</button>
      </div>}
      {!working && !result && <button className="button primary" onClick={generate}><Icon name="video" size={17} />Videoyu oluştur</button>}
      {result && <div className="reel-actions">
        <button className="button primary" onClick={share}><Icon name="share" size={17} />Instagram’da paylaş</button>
        <a className="button secondary" href={result.url} download={result.file.name}><Icon name="download" size={17} />{result.file.type === 'video/mp4' ? 'MP4 indir' : 'WebM indir'}</a>
      </div>}
      {result?.file.type === 'video/webm' && <p className="form-hint">Bu cihazın çıktısı WebM. Reels için MP4 destekleyen bir tarayıcı kullan.</p>}
      {message && <p role="status" className="form-hint">{message}</p>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </div>
  </section>
}

export function TripDialog({ route, stops, tracker, previousRoute, onOpenPrevious, onClose }) {
  const { journey, gpsNotice, storageError, start, setStatus, checkIn, remove } = tracker
  const trip = journey?.routeId === route.id ? journey : null
  const active = trip && trip.status !== 'finished'
  const next = stops.find((stop) => !trip?.visited[stop.id])

  function startTrip(withTracking) {
    if (journey && !window.confirm('Yeni bir gezi başlatmak bu tarayıcıdaki son gezi kaydını siler. Devam edilsin mi?')) return
    start(route.id, withTracking)
  }

  return <Dialog className="trip-dialog" onClose={onClose}>
    <div className="dialog-content">
      <p className="detail-location"><Icon name="pin" size={16} />{route.location}</p>
      <h2 id="dialog-title">Gezi kaydım</h2>
      <p className="trip-name">{route.name}</p>
      {!trip && <div className="trip-setup">
        <p>Durakları sırayla takip et. Varışını işaretledikten sonra gezinden dikey bir video oluşturabilirsin.</p>
        <div className="detail-actions">
          <button className="button primary" onClick={() => startTrip(true)}><Icon name="logo" size={18} />GPS ile başla</button>
          <button className="button secondary" onClick={() => startTrip(false)}>Elle takip et</button>
          {previousRoute && <button className="text-action" onClick={onOpenPrevious}>Son gezini aç</button>}
        </div>
        <p className="form-hint">Konum kaydı bu tarayıcıda kalır. Telefon ekranı kapalıyken veya başka uygulamadayken GPS kaydı kesilebilir.</p>
      </div>}
      {trip && <div className="trip-meter">
        <span><Icon name={trip.arrived ? 'check' : 'route'} size={18} />{trip.status === 'finished' ? 'Gezi tamamlandı' : trip.arrived === 'gps' ? 'GPS varışı algıladı' : trip.arrived ? 'Varış işaretlendi' : trip.status === 'tracking' ? 'GPS açık' : trip.status === 'paused' ? 'GPS duraklatıldı' : 'Elle takip açık'}</span>
        <span>{Object.keys(trip.visited).length}/{stops.length} durak</span>
        {!!trip.distance && <span>{formatDistance(trip.distance)}</span>}
      </div>}
      {storageError && <p role="alert" className="form-error">Gezi kaydı bu tarayıcıda güncellenemedi. Sayfayı kapatmadan videonu indir.</p>}
      {active && <>
        {gpsNotice && <p className="form-hint" role="status">{gpsNotice}</p>}
        <div className="detail-actions trip-controls">
          <a className="button secondary" target="_blank" rel="noreferrer" href={directions(next || route, Boolean(next))}><Icon name="logo" size={17} />{next ? 'Sonraki durağa yol tarifi' : 'Rotaya yol tarifi'}</a>
          {trip.status === 'tracking' ? <button className="button secondary" onClick={() => setStatus('paused')}>GPS’i duraklat</button> : <button className="button secondary" onClick={() => setStatus('tracking')}>GPS’i aç</button>}
        </div>
      </>}
      {stops.length > 0 && <section className="trip-stops" aria-label="Takip edilen duraklar">
        <ol>{stops.map((stop, index) => {
          const visited = trip?.visited[stop.id]
          return <li key={stop.id}>
            <span className={`stop-number ${visited ? 'visited' : ''}`}>{visited ? <Icon name="check" size={15} /> : index + 1}</span>
            <span><strong>{stop.name}</strong><small>{visited ? visited.mode === 'gps' ? 'GPS ile kaydedildi' : 'Elle işaretlendi' : stop.location}</small></span>
            {active && !visited && <button className="mini-button stop-check" onClick={() => checkIn(stop.id)} aria-label={`${stop.name}: ziyaret edildi`}>Ulaştım</button>}
          </li>
        })}</ol>
      </section>}
      {active && <div className="trip-finish">
        {!trip.arrived && <button className="button secondary" onClick={() => checkIn()}>Rotaya vardım</button>}
        <button className="button primary" disabled={!trip.arrived} onClick={() => setStatus('finished')}>Geziyi tamamla</button>
      </div>}
      {trip?.status === 'finished' && <ReelStudio route={route} journey={trip} stops={stops} />}
      {trip && <button className="text-action trip-remove" onClick={() => {
        if (window.confirm('Bu cihazdaki gezi kaydı ve kaydedilen konum noktaları silinsin mi?')) remove()
      }}>Gezi kaydını sil</button>}
    </div>
  </Dialog>
}
