import { useEffect, useRef, useState } from 'react'

export function hasCoordinates(item) {
  return Number.isFinite(item?.latitude) && Number.isFinite(item?.longitude)
}

export function distanceBetween(a, b) {
  const toRadians = Math.PI / 180
  const latitude = (b.latitude - a.latitude) * toRadians
  const longitude = (b.longitude - a.longitude) * toRadians
  const half = Math.sin(latitude / 2) ** 2 +
    Math.cos(a.latitude * toRadians) * Math.cos(b.latitude * toRadians) * Math.sin(longitude / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, half)))
}

export function routeStops(route, places) {
  return [
    ...(route.itinerary || []),
    ...places.filter((place) => place.routeId === route.id && !place.example && !place.optional),
  ]
}

function readJourney(key) {
  if (!key) return null
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null')
    if (!saved || typeof saved.routeId !== 'string' || !Array.isArray(saved.points) || !saved.visited) return null
    return saved.status === 'tracking' ? { ...saved, status: 'paused' } : saved
  } catch {
    return null
  }
}

function record(journey, point, route, stops) {
  const previous = journey.points.at(-1)
  const distance = previous ? distanceBetween(previous, point) : 0
  const elapsed = previous ? point.time - previous.time : 0
  const gap = Boolean(previous && (journey.newSegment || elapsed > 120_000))
  const reasonable = !previous || (elapsed > 0 && (gap || distance / (elapsed / 1000) < 80))
  if (!reasonable) return journey
  const append = !previous || gap || distance >= Math.max(9, Math.min(32, (point.accuracy + previous.accuracy) / 3))
  let points = append ? [...journey.points, { ...point, gap }] : journey.points
  if (points.length > 12_000) {
    points = points.filter((entry, index) => index % 2 === 0 || entry.gap || points[index + 1]?.gap)
  }
  let visited = journey.visited
  if (point.accuracy <= 50) {
    for (const stop of stops) {
      if (hasCoordinates(stop) && !visited[stop.id] && distanceBetween(point, stop) <= 125) {
        visited = { ...visited, [stop.id]: { mode: 'gps', time: point.time } }
      }
    }
  }
  const nearTarget = point.accuracy <= 50 && hasCoordinates(route) && distanceBetween(point, route) <= 125
  const arrived = journey.arrived || (nearTarget || visited !== journey.visited ? 'gps' : null)
  if (!append && visited === journey.visited && arrived === journey.arrived) return journey
  return { ...journey, points, visited, arrived, newSegment: false, distance: journey.distance + (append && !gap ? distance : 0) }
}

export function useJourney(userId, routes, places) {
  const key = userId ? `rota:journey:${userId}` : ''
  const [saved, setSaved] = useState({ key: '', journey: null })
  const [gpsNotice, setGpsNotice] = useState('')
  const [storageError, setStorageError] = useState(false)
  const definitions = useRef({ routes, places })
  definitions.current = { routes, places }
  const journey = saved.key === key ? saved.journey : null

  useEffect(() => {
    setSaved({ key, journey: readJourney(key) })
    setGpsNotice('')
    setStorageError(false)
  }, [key])

  useEffect(() => {
    if (!key || !journey) return
    try { localStorage.setItem(key, JSON.stringify(journey)) }
    catch { setStorageError(true) }
  }, [key, journey])

  function change(transform) {
    setSaved((current) => current.key === key ? { key, journey: transform(current.journey) } : current)
  }

  const routeId = journey?.routeId
  const status = journey?.status
  useEffect(() => {
    if (!key || !routeId || status !== 'tracking') return undefined
    if (!navigator.geolocation || !window.isSecureContext) {
      setGpsNotice('GPS için HTTPS ve tarayıcı konum desteği gerekir. Durakları elle işaretleyebilirsin.')
      return undefined
    }
    let active = true
    const watcher = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
      if (!active) return
      if (!Number.isFinite(coords.accuracy) || coords.accuracy > 80) {
        setGpsNotice('Daha doğru bir konum sinyali bekleniyor.')
        return
      }
      const point = {
        latitude: Math.round(coords.latitude * 1e6) / 1e6, longitude: Math.round(coords.longitude * 1e6) / 1e6,
        accuracy: coords.accuracy, time: timestamp,
      }
      if (!hasCoordinates(point) || Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) return
      setGpsNotice('')
      const { routes: currentRoutes, places: currentPlaces } = definitions.current
      const route = currentRoutes.find((item) => item.id === routeId)
      if (!route) return
      change((current) => current?.status === 'tracking' && current.routeId === routeId
        ? record(current, point, route, routeStops(route, currentPlaces))
        : current)
    }, (error) => {
      if (!active) return
      setGpsNotice(error.code === 1
        ? 'Konum izni verilmedi. Durakları elle işaretleyebilirsin.'
        : 'GPS sinyali alınamadı. Açık alanda yeniden deneniyor.')
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 })
    return () => { active = false; navigator.geolocation.clearWatch(watcher) }
  }, [key, routeId, status])

  function start(id, track) {
    setGpsNotice('')
    change(() => ({
      routeId: id, status: track ? 'tracking' : 'manual', startedAt: Date.now(),
      points: [], visited: {}, arrived: null, distance: 0,
    }))
  }

  function setStatus(next) {
    setGpsNotice('')
    change((current) => current && { ...current, status: next, newSegment: next === 'tracking',
      ...(next === 'finished' && { endedAt: Date.now() }) })
  }

  function checkIn(stopId) {
    change((current) => {
      if (!current || current.status === 'finished') return current
      const visited = stopId && !current.visited[stopId] ? { ...current.visited, [stopId]: { mode: 'manual', time: Date.now() } } : current.visited
      return { ...current, visited, arrived: current.arrived || 'manual' }
    })
  }

  function remove() {
    try {
      localStorage.removeItem(key)
      setStorageError(false)
      setGpsNotice('')
      change(() => null)
    } catch {
      setStorageError(true)
    }
  }

  return { journey, gpsNotice, storageError, start, setStatus, checkIn, remove }
}
