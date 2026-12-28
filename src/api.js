export async function api(path, data) {
  const response = await fetch(`/api/${path}`, data === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }).catch(() => { throw new Error('Sunucuya ulaşılamadı. Bağlantını kontrol et.') })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'İşlem tamamlanamadı. Tekrar dene.')
  return result
}

export function directions(item, isPlace = false) {
  const destination = item.latitude != null && item.longitude != null
    ? `${item.latitude},${item.longitude}`
    : item.directionsDestination || (isPlace ? `${item.name}, ${item.location}` : item.location)
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination, dir_action: 'navigate' })}`
}
