import { distanceBetween } from './journey.js'

export const reelDuration = 12
const width = 720
const height = 1280
const cream = '#fbefdd'
const amber = '#f8ab72'
const dark = '#15241f'

function privatePoints(points, hideEdges) {
  if (!hideEdges || points.length < 3) return hideEdges ? [] : points
  let gap = false
  const visible = []
  for (const point of points) {
    if (distanceBetween(points[0], point) < 120 || distanceBetween(points.at(-1), point) < 120) {
      gap = true
    } else {
      visible.push({ ...point, gap: gap || point.gap })
      gap = false
    }
  }
  return visible
}

function project(points) {
  const center = points[0]
  const latitudeScale = Math.cos(center.latitude * Math.PI / 180)
  const rows = points.map((point) => ({
    x: (((point.longitude - center.longitude + 540) % 360) - 180) * latitudeScale,
    y: center.latitude - point.latitude,
    gap: point.gap,
  }))
  const xs = rows.map((point) => point.x)
  const ys = rows.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const scale = Math.min(484 / Math.max(maxX - minX, 0.00001), 255 / Math.max(maxY - minY, 0.00001))
  return rows.map((point) => ({
    x: width / 2 + (point.x - (minX + maxX) / 2) * scale,
    y: 760 + (point.y - (minY + maxY) / 2) * scale,
    gap: point.gap,
  }))
}

export function reelData(journey, stops, { showTrace, hideEdges }) {
  const marked = stops.filter((stop) => journey.visited[stop.id]).sort((a, b) => journey.visited[a.id].time - journey.visited[b.id].time)
  const samples = showTrace ? privatePoints(journey.points, hideEdges) : []
  const hasTrace = samples.some((point, index) => index > 0 && !point.gap)
  if (hasTrace) return { path: project(samples), points: marked, gps: true }
  const count = Math.max(marked.length, 1)
  const path = Array.from({ length: count }, (_, index) => ({
    x: count === 1 ? width / 2 : 126 + 468 * index / (count - 1),
    y: count === 1 ? 760 : 760 + Math.sin(index * 1.5) * 60,
  }))
  return { path, points: marked, gps: false }
}

function cover(context, photo, zoom) {
  const scale = Math.max(width / photo.width, height / photo.height) * (1 + zoom * 0.045)
  const w = photo.width * scale
  const h = photo.height * scale
  context.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h)
}

function wrapped(context, value, maxWidth, maxLines) {
  const lines = []
  let current = ''
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const combined = current ? `${current} ${word}` : word
    if (current && context.measureText(combined).width > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = combined
    }
  }
  if (current) lines.push(current)
  const truncated = lines.length > maxLines
  return lines.slice(0, maxLines).map((line, index) => {
    if (context.measureText(line).width <= maxWidth && !(truncated && index === maxLines - 1)) return line
    let shortened = line
    while (shortened && context.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1)
    return `${shortened}…`
  })
}

function strokePath(context, path, limit, color, lineWidth) {
  context.strokeStyle = color
  context.lineWidth = lineWidth
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  for (let index = 0; index <= limit; index++) {
    const current = path[index]
    if (!index || current.gap) context.moveTo(current.x, current.y)
    else context.lineTo(current.x, current.y)
  }
  context.stroke()
}

function draw(context, photo, route, journey, data, progress) {
  context.fillStyle = dark
  context.fillRect(0, 0, width, height)
  if (photo) cover(context, photo, progress)
  const gradient = context.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, '#10231ac4')
  gradient.addColorStop(0.31, '#17272073')
  gradient.addColorStop(0.54, '#172720da')
  gradient.addColorStop(1, '#15241f')
  context.fillStyle = gradient
  context.fillRect(0, 0, width, height)

  context.fillStyle = cream
  context.font = 'bold 34px sans-serif'
  context.fillText('rota.', 66, 143)
  context.fillStyle = amber
  context.font = 'bold 24px sans-serif'
  wrapped(context, route.location, 570, 1).forEach((line) => context.fillText(line, 66, 238))
  context.fillStyle = cream
  context.font = '72px Georgia, serif'
  wrapped(context, route.name, 585, 3).forEach((line, index) => context.fillText(line, 62, 324 + 78 * index))

  context.fillStyle = '#14241ee8'
  context.beginPath()
  context.roundRect(59, 563, 602, 410, 25)
  context.fill()
  context.save()
  context.clip()
  context.strokeStyle = '#e3ddc920'
  context.lineWidth = 1
  context.beginPath()
  for (let x = 72; x < 659; x += 44) { context.moveTo(x, 565); context.lineTo(x, 975) }
  for (let y = 580; y < 970; y += 44) { context.moveTo(59, y); context.lineTo(661, y) }
  context.stroke()
  context.restore()

  const reveal = Math.min(1, Math.max(0, (progress - 0.12) / 0.68))
  const limit = Math.floor((data.path.length - 1) * reveal)
  strokePath(context, data.path, data.path.length - 1, '#ead9bb49', 4)
  strokePath(context, data.path, limit, amber, 7)
  const point = data.path[limit]
  context.fillStyle = '#fbab7260'
  context.beginPath()
  context.arc(point.x, point.y, 15 + Math.sin(progress * 30) * 4, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = cream
  context.beginPath()
  context.arc(point.x, point.y, 6, 0, Math.PI * 2)
  context.fill()
  if (!data.gps) {
    context.fillStyle = amber
    for (const stop of data.path.slice(0, limit)) {
      context.beginPath()
      context.arc(stop.x, stop.y, 4, 0, Math.PI * 2)
      context.fill()
    }
  }

  context.fillStyle = cream
  context.font = 'bold 22px sans-serif'
  context.fillText(data.gps ? 'Kaydedilen güzergâh' : 'Ziyaret özeti', 82, 610)
  const stop = data.points[Math.min(data.points.length - 1, Math.floor(reveal * data.points.length))]
  const summary = [
    stop ? stop.name : 'Varış kaydedildi',
    data.points.length ? `${data.points.length} ziyaret` : '',
    data.gps && journey.distance >= 100 ? `${(journey.distance / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} km GPS kaydı` : '',
  ].filter(Boolean)
  context.font = '32px Georgia, serif'
  wrapped(context, summary[0], 533, 1).forEach((line) => context.fillText(line, 81, 924))
  context.font = '22px sans-serif'
  context.fillStyle = '#ded7bf'
  context.fillText(summary.slice(1).join('  /  ') || (data.gps ? 'Kişisel gezi kaydı' : 'Durak animasyonu'), 66, 1033)
  context.fillStyle = '#ebead34d'
  context.fillRect(66, 1072, 588, 3)
  context.fillStyle = amber
  context.fillRect(66, 1072, 588 * progress, 3)
}

async function loadCover(url, signal) {
  if (!url) return null
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) return null
    return await createImageBitmap(await response.blob())
  } catch (error) {
    if (signal.aborted) throw error
    return null
  }
}

export async function createReel(canvas, route, journey, data, signal, onProgress) {
  if (!canvas.captureStream || !globalThis.MediaRecorder) throw new Error('Bu tarayıcı video oluşturmayı desteklemiyor.')
  const mime = [
    'video/mp4;codecs=avc1.42001f', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm',
  ].find((type) => MediaRecorder.isTypeSupported(type))
  if (!mime) throw new Error('Bu cihazda desteklenen bir video biçimi bulunamadı.')
  const photo = await loadCover(route.image, signal)
  if (signal.aborted) { photo?.close(); signal.throwIfAborted() }
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })
  let stream
  let recorder
  let frame
  let cleanup
  try {
    draw(context, photo, route, journey, data, 0)
    stream = canvas.captureStream(24)
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_800_000 })
    return await new Promise((resolve, reject) => {
      const chunks = []
      const abort = () => reject(new DOMException('Video iptal edildi.', 'AbortError'))
      const visibility = () => { if (document.hidden) reject(new Error('Video üretirken Rota sayfasını açık tut.')) }
      signal.addEventListener('abort', abort, { once: true })
      document.addEventListener('visibilitychange', visibility)
      cleanup = () => {
        signal.removeEventListener('abort', abort)
        document.removeEventListener('visibilitychange', visibility)
      }
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => reject(new Error('Video kaydı tamamlanamadı. Tekrar dene.'))
      recorder.onstop = () => {
        const mp4 = (recorder.mimeType || mime).startsWith('video/mp4')
        const type = mp4 ? 'video/mp4' : 'video/webm'
        const extension = mp4 ? 'mp4' : 'webm'
        const file = new File(chunks, `rota-gezi-${new Date(journey.endedAt).toISOString().slice(0, 10)}.${extension}`, { type })
        if (!file.size) reject(new Error('Video dosyası boş döndü. Tekrar dene.'))
        else resolve(file)
      }
      recorder.start()
      const start = performance.now()
      let lastPercent = -1
      function tick(time) {
        const progress = Math.min(1, Math.max(0, (time - start) / (reelDuration * 1000)))
        draw(context, photo, route, journey, data, progress)
        const percent = Math.floor(progress * 100)
        if (percent !== lastPercent) { lastPercent = percent; onProgress(percent) }
        if (progress === 1) recorder.stop()
        else frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })
  } finally {
    cleanup?.()
    cancelAnimationFrame(frame)
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    stream?.getTracks().forEach((track) => track.stop())
    photo?.close()
  }
}
