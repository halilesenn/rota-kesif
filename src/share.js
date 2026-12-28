const shareId = /^[a-z0-9][a-z0-9-]{0,79}$/

export function sharedTarget(query, pathname = '') {
  const match = /^\/(rotalar|yerler)\/([a-z0-9][a-z0-9-]{0,79})$/.exec(pathname)
  if (match) return { type: match[1] === 'rotalar' ? 'route' : 'place', id: match[2] }
  const params = new URLSearchParams(query)
  const route = params.get('rota')
  const place = params.get('yer')
  if (route && shareId.test(route)) return { type: 'route', id: route }
  if (place && shareId.test(place)) return { type: 'place', id: place }
  return null
}

export function sharedPath(target) {
  if (!target) return '/'
  const key = target.type === 'route' ? 'rota' : 'yer'
  return `/?${new URLSearchParams({ [key]: target.id })}`
}

export function safeReturnPath(value) {
  if (value === '/yonetim') return value
  if (typeof value !== 'string' || value.length > 150 || !value.startsWith('/?')) return '/'
  return sharedPath(sharedTarget(value.slice(1)))
}

export function socialLinks(url, title) {
  return [
    { name: 'WhatsApp', url: `https://wa.me/?${new URLSearchParams({ text: `${title} ${url}` })}` },
    { name: 'Telegram', url: `https://t.me/share/url?${new URLSearchParams({ url, text: title })}` },
    { name: 'X', url: `https://x.com/intent/tweet?${new URLSearchParams({ url, text: title })}` },
  ]
}
