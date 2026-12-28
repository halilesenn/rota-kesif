const escape = (value) => String(value).replace(/[&<>"']/g, (letter) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[letter])
const embedded = (value) => JSON.stringify(value).replace(/</g, '\\u003c')
const home = '/'
const listing = '/rotalar'
const pathFor = (kind, id) => `/${kind === 'route' ? 'rotalar' : 'yerler'}/${id}`

function summary(kind, item) {
  return item.publicSummary || item.tagline ||
    `${item.name} · ${item.location}. ${kind === 'route' ? 'Rota duraklarını' : 'Durak bilgilerini'} üye hesabınla keşfet.`
}

function card(kind, item, settings) {
  return {
    id: item.id, kind, name: item.name, location: item.location, routeId: item.routeId,
    path: pathFor(kind, item.id), image: item.image.startsWith('/images/') ? item.image : settings.image,
    summary: summary(kind, item), seoTitle: item.seoTitle, seoDescription: item.seoDescription,
    source: item.source, updated: item.control.updated,
    ...(item.publicCoordinates && Number.isFinite(item.latitude) && Number.isFinite(item.longitude) && { latitude: item.latitude, longitude: item.longitude }),
  }
}

export function makeSeo({ community, governance, origin }) {
  const trustedOrigin = origin?.startsWith('https://') ? origin : null
  const absolute = (path) => trustedOrigin ? new URL(path, trustedOrigin).href : path
  const publicPages = (settings, catalog) => {
    const { routes, places } = community.publicCatalog(catalog)
    return [...routes.map((item) => card('route', item, settings)), ...places.map((item) => card('place', item, settings))]
  }
  const isIndexed = (settings) => Boolean(trustedOrigin && settings.indexing)

  function render(url) {
    const settings = governance.settings()
    const { pathname } = url
    const root = pathname === home || pathname === '/index.html'
    const admin = pathname === '/yonetim'
    const isListing = pathname === listing
    const match = /^\/(rotalar|yerler)\/([a-z0-9][a-z0-9-]{0,79})$/.exec(pathname)
    if (!root && !admin && !isListing && !match) return null

    const catalog = community.catalog()
    const pages = publicPages(settings, catalog)
    const item = match && pages.find((entry) => entry.path === pathname)
    const missing = Boolean(match && !item)
    const kind = root ? 'home' : admin ? 'admin' : isListing ? 'routes' : missing ? 'missing' : item.kind
    const shared = root && (url.searchParams.has('rota') || url.searchParams.has('yer') || url.searchParams.has('oauth'))
    const index = isIndexed(settings) && !admin && !missing && !shared
    const canonical = index ? absolute(item?.path || (isListing ? listing : home)) : null
    const title = item?.seoTitle || (item ? `${item.name} | ${settings.name}` :
      isListing ? `Gezi rotaları | ${settings.name}` : admin ? `Yönetim | ${settings.name}` : missing ? `Sayfa bulunamadı | ${settings.name}` : settings.title)
    const description = item?.seoDescription || item?.summary.slice(0, 180) || settings.description
    const image = absolute(item?.image || settings.image)
    const related = item?.kind === 'route' ? pages.filter((entry) => entry.routeId === item.id) : []
    const graph = []
    if (index) {
      graph.push({ '@type': 'WebSite', '@id': `${absolute(home)}#website`, name: settings.name, url: absolute(home), inLanguage: 'tr-TR' })
      if (item) {
        const location = { '@type': 'Place', name: item.location }
        if (item.latitude !== undefined) location.geo = { '@type': 'GeoCoordinates', latitude: item.latitude, longitude: item.longitude }
        graph.push({
          '@type': item.kind === 'route' ? 'TouristTrip' : 'TouristAttraction',
          name: item.name, description: item.summary, url: canonical, image,
          ...(item.source && { sameAs: item.source }),
          ...(item.kind === 'route' ? {
            tripOrigin: location,
            ...(related.length && { itinerary: { '@type': 'ItemList', itemListElement: related.map((entry, i) => ({ '@type': 'ListItem', position: i + 1, name: entry.name, url: absolute(entry.path) })) } }),
          } : { ...location, '@type': 'TouristAttraction', name: item.name, address: item.location }),
        })
        graph.push({ '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: settings.name, item: absolute(home) },
          { '@type': 'ListItem', position: 2, name: 'Rotalar', item: absolute(listing) },
          { '@type': 'ListItem', position: 3, name: item.name, item: canonical },
        ] })
      } else if (isListing) {
        graph.push({ '@type': 'ItemList', itemListElement: pages.filter(({ kind }) => kind === 'route').map((entry, i) => ({ '@type': 'ListItem', position: i + 1, name: entry.name, url: absolute(entry.path) })) })
      }
    }
    const meta = [
      `<title>${escape(title)}</title>`,
      `<meta name="description" content="${escape(description)}">`,
      `<meta name="robots" content="${index ? 'index,follow,max-image-preview:large' : 'noindex,follow'}">`,
      ...(canonical ? [`<link rel="canonical" href="${escape(canonical)}">`] : []),
      ...(root && settings.verification && trustedOrigin ? [`<meta name="google-site-verification" content="${escape(settings.verification)}">`] : []),
      ...Object.entries({
        'og:type': 'website', 'og:site_name': settings.name, 'og:locale': 'tr_TR', 'og:title': title,
        'og:description': description, 'og:image': image, ...(canonical && { 'og:url': canonical }),
      }).map(([key, value]) => `<meta property="${key}" content="${escape(value)}">`),
      ...Object.entries({ 'twitter:card': 'summary_large_image', 'twitter:title': title, 'twitter:description': description, 'twitter:image': image })
        .map(([key, value]) => `<meta name="${key}" content="${escape(value)}">`),
      ...(graph.length ? [`<script type="application/ld+json">${embedded({ '@context': 'https://schema.org', '@graph': graph })}</script>`] : []),
    ].join('\n')
    return {
      status: missing ? 404 : 200, index, meta,
      data: {
        catalog: community.guestCatalog(catalog), site: { name: settings.name, description: settings.description },
        page: { kind, item: item || null, related },
      },
    }
  }

  function robots() {
    if (!trustedOrigin) return 'User-agent: *\nDisallow: /\n'
    const rules = 'User-agent: *\nDisallow: /api/\nDisallow: /yonetim\n'
    return governance.settings().indexing ? `${rules}Sitemap: ${absolute('/sitemap.xml')}\n` : rules
  }

  function sitemap() {
    const settings = governance.settings()
    const pages = isIndexed(settings) ? [{ path: home }, { path: listing }, ...publicPages(settings)] : []
    const urls = pages.map(({ path, updated }) => {
      const date = updated && /^\d{4}-\d{2}-\d{2}/.exec(updated)?.[0]
      return `  <url><loc>${escape(absolute(path))}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`
    })
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`
  }

  return { render, robots, sitemap }
}

export function renderDocument(template, page, markup) {
  return template.replace(/<title>[^<]*<\/title>/, () => page.meta)
    .replace('<div id="root"></div>', () => `<div id="root">${markup}</div><script id="rota-bootstrap" type="application/json">${embedded(page.data)}</script>`)
}
