const guides = [
  {
    id: 'bursa-tarihi-merkez',
    name: 'Bursa Tarihî Merkez Yürüyüşü',
    location: 'Osmangazi ve Yıldırım, Bursa',
    province: 'Bursa',
    description: 'Yarım günlük yürüyüşe Ulu Cami’de başla. Hanlar Bölgesi’nde Koza Han’ın avlusuna uğra, ardından Yeşil semtine çıkıp rotayı Yeşil Türbe’de bitir.',
    stops: [
      {
        id: 'bursa-ulu-cami', name: 'Bursa Ulu Cami', district: 'Osmangazi',
        description: 'Bursa’nın tarihî merkezinde yer alan Ulu Cami, çok kubbeli yapısı ve iç mekândaki hat levhalarıyla öne çıkar.',
        source: 'https://bursa.ktb.gov.tr/TR-158320/bursa-ulu-cami.html',
      },
      {
        id: 'bursa-koza-han', name: 'Koza Han', district: 'Osmangazi',
        description: 'İpek ticaretiyle anılan iki katlı tarihî hanın revaklı avlusunu ve ortasındaki mescidi gör.',
        source: 'https://visitbursa.org.tr/tr/mekanlar/koza-han-118',
      },
      {
        id: 'bursa-yesil-turbe', name: 'Yeşil Türbe', district: 'Yıldırım',
        description: 'Çelebi Mehmed’in türbesi Yeşil Külliyesi’nin parçasıdır. Sekizgen yapı turkuaz çinileriyle tanınır.',
        source: 'https://visitbursa.org.tr/tr/mekanlar/yesil-turbe-42',
      },
    ],
  },
  {
    id: 'izmir-efes-selcuk',
    name: 'Efes ve Selçuk Arkeoloji Rotası',
    location: 'Selçuk, İzmir',
    province: 'İzmir',
    district: 'Selçuk',
    description: 'Bir günü Efes Örenyeri ile Selçuk merkezindeki iki durağa ayır. Sabah antik kenti gez, öğleden sonra Efes Müzesi’ne geç ve günü Ayasuluk Tepesi’nde tamamla.',
    stops: [
      {
        id: 'izmir-efes-orenyeri', name: 'Efes Örenyeri',
        description: 'Antik kentin taş caddeleri boyunca Celsus Kütüphanesi cephesini ve Büyük Tiyatro’yu gör.',
        source: 'https://muze.gov.tr/muze-detay?SectionId=EFS01&distId=EFS',
      },
      {
        id: 'izmir-efes-muzesi', name: 'Efes Müzesi',
        description: 'Selçuk merkezindeki müzede Efes Artemisi heykelleri, sikkeler ve Yamaç Evler kazılarından çıkarılan buluntular sergilenir.',
        source: 'https://kvmgm.ktb.gov.tr/TR-44104/izmir-efes-muze-mudurlugu.html',
      },
      {
        id: 'izmir-ayasuluk', name: 'Ayasuluk Tepesi ve St. Jean Bazilikası',
        description: 'Selçuk’a bakan tepede St. Jean Bazilikası’nın kalıntılarıyla Ayasuluk Kalesi’nin surları aynı arkeolojik alanın parçalarıdır.',
        source: 'https://muze.gov.tr/muze-detay?distId=MRK&sectionId=IAO01',
        tags: ['view'],
      },
    ],
  },
  {
    id: 'bolu-orman-golleri',
    name: 'Bolu Orman Gölleri Rotası',
    location: 'Bolu',
    province: 'Bolu',
    description: 'Araçla iki güne yayılabilen bir doğa rotası. İlk gün Abant ve Gölcük’te göl kıyısında yürü. İkinci günü Yedigöller’in orman içi patikalarına ayır.',
    stops: [
      {
        id: 'bolu-abant', name: 'Abant Gölü Millî Parkı',
        description: 'Ağaçlık yamaçların çevrelediği Abant Gölü’nün kıyısında yürüyüşe çık ve göle bakan seyir noktalarında mola ver.',
        source: 'https://bolge9.tarimorman.gov.tr/Sayfalar/Detay.aspx?TermId=dcbda54d-586f-4170-8f13-9bd6f4df4eed&TermSetId=368e785b-af33-487d-a98d-c11d5495130b&UrlSuffix=203',
        tags: ['nature', 'view'],
      },
      {
        id: 'bolu-golcuk', name: 'Gölcük Tabiat Parkı', district: 'Merkez',
        description: 'Ormanla çevrili göletin kıyısındaki yürüyüş yolunu takip et. Kıyı, suya yansıyan ağaçları fotoğraflamak için bir durak.',
        source: 'https://bolge9.tarimorman.gov.tr/Menu/55/Bolu-Golcuk-Tabiat-Parki',
        tags: ['nature', 'view'],
      },
      {
        id: 'bolu-yedigoller', name: 'Yedigöller Millî Parkı',
        description: 'Büyükgöl ve Deringöl çevresinden başlayarak ormanın içindeki göl kıyılarını keşfet. Sonbaharda kayın ormanı renk değiştirir.',
        source: 'https://bolu.gov.tr/yedigoller-milli-parki',
        tags: ['nature', 'view'],
      },
    ],
  },
  {
    id: 'sanliurfa-gobeklitepe',
    name: 'Göbeklitepe’den Balıklıgöl’e',
    location: 'Şanlıurfa',
    province: 'Şanlıurfa',
    description: 'Sabah Göbeklitepe’yi gez. Şehir merkezine dönüp Arkeoloji Müzesi’nde buluntuları gör ve günü Balıklıgöl çevresinde yürüyerek tamamla.',
    stops: [
      {
        id: 'urfa-gobeklitepe', name: 'Göbeklitepe Örenyeri', district: 'Haliliye',
        description: 'Neolitik döneme ait dairesel yapılarda T biçimli dikilitaşları ve hayvan kabartmalarını ziyaret güzergâhından gör.',
        source: 'https://www.muze.gov.tr/muze-detay?DistId=SGT&SectionId=SGT01',
      },
      {
        id: 'urfa-arkeoloji-muzesi', name: 'Şanlıurfa Arkeoloji Müzesi', district: 'Eyyübiye',
        description: 'Balıklıgöl Adamı ve Göbeklitepe kazı buluntularının sergilendiği müze, örenyerinde gördüklerini bölgenin tarihiyle birlikte ele alır.',
        source: 'https://muze.gov.tr/muze-detay?distId=SUM&sectionId=SUM02',
      },
      {
        id: 'urfa-balikligol', name: 'Balıklıgöl', district: 'Eyyübiye',
        description: 'Halilürrahman Gölü ve yanı başındaki Aynzeliha Gölü’nü içine alan tarihî alanda taş revakları ve göl kıyısını keşfet.',
        source: 'https://www.sanliurfa.gov.tr/balikligol2',
        tags: ['view'],
      },
    ],
  },
]

const guideImage = (id) => `/images/${id}.jpg`

export const guideRoutes = guides.map(({ stops, province, district, ...route }) => {
  const first = stops[0]
  return {
    ...route,
    region: { province, district },
    image: guideImage(first.id),
    alt: `${first.name} için temsili gezi görseli`,
    directionsDestination: [first.name, first.district || district, province].filter(Boolean).join(', '),
  }
})

export const guidePlaces = guides.flatMap(({ id: routeId, province, district: routeDistrict, stops }) =>
  stops.map(({ district = routeDistrict, ...stop }) => ({
    ...stop,
    routeId,
    category: 'visit',
    location: [district, province].filter(Boolean).join(', '),
    region: { province, district },
    image: guideImage(stop.id),
  })),
)
