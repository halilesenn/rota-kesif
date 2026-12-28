import { guidePlaces, guideRoutes } from './guide-routes.js'

export const categories = [
  { id: 'all', name: 'Tümü', icon: 'grid' },
  { id: 'visit', name: 'Gezilecek Yerler', singular: 'Gezilecek yer', icon: 'mountain' },
  { id: 'food', name: 'Restoranlar', singular: 'Restoran', icon: 'food' },
  { id: 'stay', name: 'Oteller', singular: 'Otel', icon: 'bed' },
  { id: 'coffee', name: 'Kafeler', singular: 'Kafe', icon: 'coffee' },
]

export const experiences = [
  { id: 'breakfast', name: 'Kahvaltı', icon: 'coffee', suggestion: 'Sabah' },
  { id: 'nature', name: 'Doğa', icon: 'mountain', suggestion: 'Gündüz' },
  { id: 'view', name: 'Manzara', icon: 'eye', suggestion: 'Gün batımı' },
  { id: 'dinner', name: 'Akşam yemeği', icon: 'food', suggestion: 'Akşam' },
  { id: 'stay', name: 'Konaklama', icon: 'bed', suggestion: 'Gece' },
]

export const routes = [
  {
    id: 'kapadokya', title: 'Kapadokya’da\ngün doğumu', name: 'Kapadokya Rotası', location: 'Kapadokya, Nevşehir',
    tagline: 'Peribacaları, gökyüzünde süzülen balonlar ve taş sokaklarda saklı keşifler.',
    description: 'Sabahı Göreme vadilerinde karşıla, kaya oyma yapıları keşfet ve günü manzaralı bir terasta tamamla.',
    image: '/images/kapadokya.jpg', alt: 'Göreme üzerinde gün doğumunda süzülen sıcak hava balonları',
  },
  {
    id: 'kas', title: 'Kaş’ın turkuaz\nkıyıları', name: 'Kaş Rotası', location: 'Kaş, Antalya',
    tagline: 'Turkuaz koylar, taş sokaklar ve denize açılan küçük molalar.',
    description: 'Eski çarşıdan denize in, yarımadanın manzaralarını seyret ve kıyı boyunca yeni duraklar keşfet.',
    image: '/images/kas.jpg', alt: 'Turkuaz bir Akdeniz koyuna bakan Kaş kıyıları',
  },
  {
    id: 'istanbul', title: 'İstanbul’da\nsokak sokak', name: 'İstanbul Rotası', location: 'Beyoğlu, İstanbul',
    tagline: 'Galata’nın merdivenlerinden Karaköy’ün kıyısına uzanan bir şehir yürüyüşü.',
    description: 'Galata çevresinde yürüyüşe başla, Karaköy sokaklarında mola ver ve kıyıya doğru ilerle.',
    image: '/images/istanbul.jpg', alt: 'İstanbul’da bir akşamüstü Galata Kulesi ve çevresi',
  },
  {
    id: 'sapanca', title: 'Sapanca’da\ngöl kenarı', name: 'Sapanca Gölü Rotası', location: 'Sapanca, Sakarya',
    tagline: 'Dere kenarında kahvaltı, göl kıyısında yürüyüş ve doğaya yakın bir konaklama.',
    description: 'Sabahı Mahmudiye’de kahvaltıyla başlat. Öğleden sonra Sapanca Gölü kıyısına in, akşam Kırkpınar’da konakla. Durak ayrıntılarında işletmelerin kendi bilgilerini bulabilirsin.',
    region: { province: 'Sakarya', district: 'Sapanca' },
    image: '/images/sapanca.jpg', alt: 'Sapanca Gölü ve ağaçlık yamaçlardan ilham alan temsili manzara',
  },
  ...guideRoutes,
]

const image = (name) => `/images/${name}.jpg`

export const featuredPlaces = [
  {
    id: 'goreme', routeId: 'kapadokya', category: 'visit', name: 'Göreme Açık Hava Müzesi', location: 'Göreme, Nevşehir',
    image: image('goreme'), description: 'Kayalara oyulmuş kiliseleri, şapelleri ve vadinin taş patikalarını yürüyerek keşfedebileceğin bir durak.',
  },
  {
    id: 'teras', routeId: 'kapadokya', category: 'food', name: 'Vadi Terası', location: 'Uçhisar, Nevşehir',
    image: image('teras'), example: true, description: 'Kapadokya manzarasına karşı yerel tatlar ve gün batımında uzun bir sofra için örnek bir restoran durağı.',
  },
  {
    id: 'magara', routeId: 'kapadokya', category: 'stay', name: 'Taş Avlu Butik Otel', location: 'Göreme, Nevşehir',
    image: image('magara-otel'), example: true, description: 'Kaya oyma odalar ve taş bir avludan ilham alan örnek bir konaklama durağı.',
  },
  {
    id: 'kahve', routeId: 'kapadokya', category: 'coffee', name: 'Avlu Kahve', location: 'Ortahisar, Nevşehir',
    image: image('kahve'), example: true, description: 'Taş avluda Türk kahvesi ve tatlı molası fikri veren örnek bir kafe durağı.',
  },
  {
    id: 'kas-merkez', routeId: 'kas', category: 'visit', name: 'Kaş Uzun Çarşı', location: 'Kaş, Antalya',
    image: image('kas'), description: 'Arnavut kaldırımlı sokakları, taş evleri ve küçük dükkânlarıyla limana yakın bir yürüyüş durağı.',
  },
  {
    id: 'galata', routeId: 'istanbul', category: 'visit', name: 'Galata Kulesi', location: 'Beyoğlu, İstanbul',
    image: image('istanbul'), description: 'Galata’nın sokaklarını keşfetmeye başlamak için Haliç’e bakan tarihî bir buluşma noktası.',
  },
  {
    id: 'sapanca-sopeli', routeId: 'sapanca', category: 'food', name: 'Sopeli Doğal Yaşam Köyü',
    location: 'Mahmudiye, Sapanca, Sakarya', region: { province: 'Sakarya', district: 'Sapanca', neighborhood: 'Mahmudiye' },
    image: image('sapanca-kahvalti'), tags: ['breakfast', 'nature'],
    description: 'Mahmudiye’de, akarsu kenarında serpme kahvaltı sunan bir restoran. Açık havada kahvaltı planlayanlar için sabah durağı.',
    source: 'https://sopeli.com.tr/',
  },
  {
    id: 'sapanca-sahil', routeId: 'sapanca', category: 'visit', name: 'Sapanca Gölü Sahili',
    location: 'Sapanca, Sakarya', region: { province: 'Sakarya', district: 'Sapanca' },
    image: image('sapanca'), tags: ['view', 'nature'],
    description: 'Göl ve ağaçlık yamaç manzarası eşliğinde kıyıda yürüyüş ve fotoğraf molası. Rehberdeki restoran ile konaklama arasında açık hava durağı.',
    source: 'https://www.sapanca.gov.tr/sapanca-golu1',
  },
  {
    id: 'sapanca-didi', routeId: 'sapanca', category: 'stay', name: 'DİDİ Otel Sapanca',
    location: 'Kırkpınar, Sapanca, Sakarya', region: { province: 'Sakarya', district: 'Sapanca' },
    image: image('sapanca-konaklama'), tags: ['stay', 'view', 'nature', 'dinner'],
    description: 'Kırkpınar’da göl ve ormana yakın konaklama. Bahçe ve manzara arayanlar için uygun bir gece durağı. Tesisin bahçesinde Mare Gastro restoranı bulunuyor.',
    source: 'https://www.sapancadidiotel.com/',
  },
  {
    id: 'sapanca-nevras', routeId: 'sapanca', optional: true, category: 'food', name: 'Nevras Cafe & Restaurant',
    location: 'Sapanca, Sakarya', region: { province: 'Sakarya', district: 'Sapanca' },
    image: image('sapanca-nevras'), tags: ['breakfast', 'view', 'dinner'],
    description: 'Sapanca Gölü’nü yukarıdan gören, kahvaltı ve akşam yemeği seçenekleri sunan alternatif bir durak. Göl manzarası isteyenler için değerlendirilebilir.',
    source: 'https://nevrasrestaurant.com/',
  },
  {
    id: 'sapanca-richmond', routeId: 'sapanca', optional: true, category: 'stay', name: 'Richmond Nua Wellness-Spa',
    location: 'Rüstempaşa, Sapanca, Sakarya', region: { province: 'Sakarya', district: 'Sapanca', neighborhood: 'Rüstempaşa' },
    image: image('sapanca-richmond'), tags: ['stay', 'view'],
    description: 'Rüstempaşa’da göl kıyısında, spa odaklı konaklama seçeneği. Kırkpınar’da kalmak yerine göl kenarında konaklamak isteyenler için alternatif.',
    source: 'https://www.richmondnua.com/lokasyon-iletisim/',
  },
  ...guidePlaces,
]
