# Rota

Türkiye’de gezi yerlerini, restoranları, otelleri ve kafeleri keşfetmek ve rotalar üzerinde paylaşmak için mobil uyumlu bir web uygulaması. Arayüz React ve Vite, sunucu Node.js ve SQLite kullanır.

## Yerel geliştirme

Node.js 24.12 veya üzeriyle proje dizininde çalıştır:

```sh
npm install
npm run dev
```

[http://localhost:5173](http://localhost:5173) adresini aç. Yerel geliştirmede gönderim ayarları boşsa e-posta doğrulama bağlantısı sunucu terminaline yazılır. Bu davranış yalnızca geliştirme sunucusu döngü adresinde çalışırken etkinleşir.

Çalışma alanında SQLite dosyası açılamıyorsa PowerShell’de yazılabilir bir dizin seçerek başlatabilirsin:

```powershell
$env:ROTA_DB = Join-Path ([IO.Path]::GetTempPath()) 'rota-local-preview.sqlite'
$env:ROTA_VITE_CACHE = Join-Path ([IO.Path]::GetTempPath()) 'rota-local-vite-cache'
npm run dev
```

## Üretim

```sh
npm run build
npm start
```

Üretim sunucusu varsayılan olarak 4173 numaralı portta çalışır. İnternete açmak için HTTPS sunan bir ters vekil veya barındırma servisi kullan. `.env.example` dosyasındaki `ROTA_ORIGIN` ayarına tam HTTPS kökenini, `RESEND_API_KEY` ayarına gönderim anahtarını, `ROTA_EMAIL_FROM` ayarına Resend’de doğrulanmış alan adına ait gönderen adresini yaz. Bu değişkenleri sunucu ortamında veya git dışında tutulan `.env` dosyasında tanımlayabilirsin. Veritabanı için kalıcı bir disk kullan ve düzenli SQLite yedeği al. [Resend e-posta API’si](https://resend.com/docs/api-reference/emails/send-email)

## Üyelik ve rota paylaşımı

- Misafirler seçili örnek rotaları ve keşif kartlarını ön izler. Ayrıntılar, kullanıcı fotoğrafları, ziyaretçi notları ve paylaşım işlemleri doğrulanmış bir oturum gerektirir.
- Doğrulama bağlantısı tek kullanımlıktır ve 24 saat geçerlidir. Bağlantının süresi dolarsa aynı e-posta ile kayıt formunu tekrar göndererek yeni bağlantı alabilirsin.
- Üyeler fotoğraflı rota ve durak yayımlar, rotalara ziyaretçi notu ekler ve paylaşımları beğenir. Bir üyenin aynı içeriği tekrar açması görüntülemeyi artırmaz. Başka bir üyeden gelen ilk beğeni içerik sahibinin bildirimlerine düşer.
- Telefon konumu yalnızca formdaki düğmeye dokunup tarayıcı izni verilince alınır. Paylaşıma eklenirse enlem ve boylam kaydedilir ve yol tarifinde hedef olarak kullanılır. Koordinat paylaşılmazsa yer veya bölge adı kullanılır. Mobil tarayıcılar güvenli bağlantı gerektirir. [Tarayıcı konum API’si](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/getCurrentPosition)
- Yol tarifi kayıtlı hedefi Google Maps uygulamasında veya tarayıcıda açar. Google Maps URL entegrasyonu için API anahtarı gerekmez. [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)
- Favoriler üyeye göre ayrılır ve kullanılan tarayıcıda saklanır.
- Kayıtta telefon, yaşanılan il ve ilçe isteğe bağlıdır. Bölge listeleri birbirine bağlıdır. Bu bilgileri **Hesabım** bölümünden güncelleyebilir veya temizleyebilirsin. Telefon numarası profil bilgisidir ve SMS doğrulaması uygulanmaz. Telefon, il, ilçe ve e-posta yalnızca hesap sahibinin profilinde görünür.
- Rota ve yer ayrıntılarındaki **Paylaş** menüsünde WhatsApp, Telegram, X, bağlantı kopyalama ve desteklenen cihazlarda sistem paylaşımı vardır. Bağlantıyı alan kişi doğrulanmış bir hesaba giriş yaptığında ilgili rota veya yer açılır. [Telegram paylaşımı](https://core.telegram.org/widgets/share), [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)

### Google ve Apple ile giriş

Sağlayıcılar ayrı ayrı etkinleştirilir. Ayarları proje kökündeki git dışında tutulan `.env` dosyasına ya da sunucu ortamına gir ve sunucuyu yeniden başlat. Gizli anahtarları istemci koduna veya GitHub deposuna ekleme.

- **Google.** Google Cloud’da bir Web application OAuth istemcisi oluştur. Geri dönüş adresi olarak `ROTA_ORIGIN` ile aynı alan adındaki `/api/auth/google/callback` yolunu kaydet. `ROTA_GOOGLE_CLIENT_ID` ve `ROTA_GOOGLE_CLIENT_SECRET` değerlerini sunucuda tanımla. Google yerel geliştirmede kayıtlı localhost dönüş adresini de destekler. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
- **Apple.** Apple Developer hesabında Sign in with Apple etkin bir birincil App ID ile ilişkili Services ID oluştur. Web alan adını ve `https://alan-adin/api/auth/apple/callback` dönüş adresini kaydet. Services ID, Team ID, Key ID ve `.p8` özel anahtarının Base64 karşılığını sırasıyla `ROTA_APPLE_CLIENT_ID`, `ROTA_APPLE_TEAM_ID`, `ROTA_APPLE_KEY_ID` ve `ROTA_APPLE_PRIVATE_KEY_BASE64` olarak tanımla. Apple web girişi için HTTPS alan adı gerekir. [Apple web girişi yapılandırması](https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple)
- Aynı e-postayla mevcut bir Rota hesabın varsa önce o hesaba giriş yapıp **Hesabım → Bağlı hesaplar** bölümünden sağlayıcıyı bağla. Google Workspace ya da Gmail dışındaki bazı Google hesaplarında da önce Rota e-posta doğrulaması gerekir. Sağlayıcı erişim ve yenileme belirteçleri Rota’da saklanmaz.

## Yolculuk takibi ve Reels

Bir rota ayrıntısında **Rotayı takip et** düğmesini aç. **GPS ile başla** yalnızca tarayıcı izin verirse konum noktalarını kaydeder. Doğruluk yeterliyse kayıtlı hedefe veya konumu bilinen bir durağa 125 metreye kadar yaklaşıldığında otomatik varış işareti oluşur. **Elle takip et** ile konum izni olmadan durakları veya varışı işaretleyebilirsin. **Sonraki durağa yol tarifi** Google Maps’i açar. Tarayıcı arka plandayken, cihaz kilitliyken veya Google Maps’e geçildiğinde konum takibi kesilebilir. [Tarayıcı konum takibi](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition)

**Rota bağlantısı** gezi rotasını başka birine gönderebileceğin adresi kopyalar. Bağlantıyı alan kullanıcı hesabına giriş yaptığında doğrudan rota ayrıntısına gider.

**Geziyi tamamla** ardından **Videoyu oluştur** ile dikey 720 × 1280, 12 saniyelik animasyon üret. GPS verisi varsa kaydedilen çizgiyi, elle takipte ziyaret sırasını gösterir. Varsayılan ayar GPS kaydının başlangıç ve bitiş noktalarının 120 metre çevresini videodan çıkarır. GPS çizgisini tamamen gizleyebilir ve video başlığını değiştirebilirsin. Son gezi kaydı hesap bazında tarayıcıda tutulur ve silinebilir. Video, gezi noktaları ve ön izleme cihazda işlenir. [Tarayıcı video biçimi desteği](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static)

**Instagram’da paylaş** düğmesi desteklenen cihazlarda dosyayı işletim sisteminin paylaşım menüsüne verir. Instagram menüde görünmüyorsa MP4 olarak indir ve Instagram’da Reels oluştururken galeriden seç. Tarayıcı yalnızca WebM üretebiliyorsa uygulama bu biçimi belirtir. Meta'nın doğrudan yayımlama API’si profesyonel hesap yetkileri gerektirir. [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [Meta içerik yayımlama](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

## Bölgeye göre arama ve öneriler

- Rota ve yer formlarındaki il, ilçe, mahalle ve köy listeleri TurkiyeAPI v2 verisinin yerel kopyasından beslenir. Kopyada 81 il, 973 ilçe, 32.279 mahalle ve 18.183 köy vardır. Her seviyede elle giriş yapılabilir. Rotalara sırayla girilen planlı duraklar eklenebilir. [Veri setleri](https://docs.turkiyeapi.dev/tr/v2/guide/datasets), [TurkiyeAPI lisansı](./location-data/LICENSE-TurkiyeAPI.txt)
- **Öneriler** bölge ve deneyim etiketine göre süzer. Kahvaltı, doğa, manzara, akşam yemeği ve konaklama seçenekleri Rota’daki beğeni veya görüntüleme sayısına göre sıralanır. Beğeni bulunmayan sonuçlarda bu durum gösterilir.
- **Sapanca seçkisi** sabah kahvaltısı, gündüz göl kıyısı ve akşam konaklama için ayrı duraklar gösterir. Bilgiler işletme ve kurum kaynaklarına dayanır, fotoğraflar temsilidir. [Sopeli](https://sopeli.com.tr/), [Nevras](https://nevrasrestaurant.com/), [Sapanca Kaymakamlığı](https://www.sapanca.gov.tr/sapanca-golu1), [DİDİ Otel](https://www.sapancadidiotel.com/), [Richmond Nua](https://www.richmondnua.com/lokasyon-iletisim/)

## Yönetim paneli

`ROTA_ADMIN_EMAILS` ayarına yönetici olacak doğrulanmış Rota e-posta adreslerini virgülle ayırarak yaz. Sunucuyu yeniden başlat, listedeki hesabınla giriş yap ve **Yönetim paneli** bağlantısını veya `/yonetim` adresini aç.

| Rol | Yetkiler |
| --- | --- |
| Üye | Rota ve durak paylaşımı, ziyaretçi notları, beğeni ve kişisel profil |
| Editör | Rota ve durak ekleme, metin ve konum düzenleme, yayın onayı, içerik ve not moderasyonu, arama ön izlemeleri |
| Yönetici | Editör yetkileri, üye erişimini askıya alma, editör atama, site ve arama ayarları, işlem geçmişi |

Yönetim yetkileri her istekte sunucuda kontrol edilir. Yönetici ataması sunucu ayarından yapılır. Üye listesinde e-posta maskelenir. Telefon ve ikamet bilgileri hesap sahibinin profilinde kalır. Askıya alma mevcut oturumları kapatır. Gizlenen rotaların durakları ve üye fotoğrafları da kataloğun dışına çıkarılır. Yönetici **Site ve arama** bölümünde üye paylaşımları için yayın öncesi incelemeyi açabilir. Yönetim işlemleri geçmişe kaydedilir. [OWASP erişim denetimi](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

```sh
npm test
npm run build
npm start
```

### SEO ve GEO

React ana sayfayı, rota listesini ve herkese açılmış rehber ön izlemelerini Node.js üzerinde oluşturur. Üye ayrıntıları, notlar ve yönetim paneli arama dizinine giremez. **Site ve arama** bölümünde site adı, varsayılan arama başlığı ve açıklaması, paylaşım görseli, Search Console doğrulama kodu ve dizine açma tercihi yönetilir. Editörler içerik bazında herkese açık özet ve arama alanları tanımlayabilir.

Canlı ortamın `ROTA_ORIGIN` değeri HTTPS olarak ayarlandığında herkese açık sayfalar için kanonik adresler, Open Graph, X kartları ve JSON-LD üretilir. Rehberin yayımlanmış konumu ve kaynak bağlantıları yapılandırılmış veriye yansır. Kesin koordinatlar yalnızca editör açıkça ön izlemeye eklediğinde gösterilir. `/sitemap.xml` yalnızca dizine uygun sayfaları listeler ve `/robots.txt` arama botlarına site haritasını bildirir. Dizine açma tercihi kapatılırsa dizine uygunluk işareti kaldırılır ve site haritası boş döner. Search Console doğrulaması ve site haritası bildirimi canlı alan adıyla gerçekleştirilir. [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [Site haritaları](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Google üretken arama rehberi](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)

Yönetim ekranı ayrı bir istemci paketi olarak gerektiğinde yüklenir. Sürüm kimlikli JS ve CSS dosyaları uzun süre önbelleğe alınır. Üretimde HTML, JS ve CSS destekleyen istemcilere gzip ile sunulur.

## Rehber rotaları

Bu rotalar ve sıralı durakları, üye girişiyle **Rotalar** bölümünden açılabilir. Her durağın ayrıntısında bilgi kaynağı ve yol tarifi yer alır. Gezi sıraları Rota’nın önerisidir. Durakların temsili görselleri yerleşik ImageGen ile oluşturulmuştur.

- **Bursa Tarihî Merkez Yürüyüşü** Ulu Cami, Koza Han ve Yeşil Türbe. [Bursa İl Kültür ve Turizm Müdürlüğü](https://bursa.ktb.gov.tr/TR-158320/bursa-ulu-cami.html), [Koza Han](https://visitbursa.org.tr/tr/mekanlar/koza-han-118), [Yeşil Türbe](https://visitbursa.org.tr/tr/mekanlar/yesil-turbe-42)
- **Efes ve Selçuk Arkeoloji Rotası** Efes Örenyeri, Efes Müzesi ve Ayasuluk Tepesi. [Efes Örenyeri](https://muze.gov.tr/muze-detay?SectionId=EFS01&distId=EFS), [Efes Müzesi](https://kvmgm.ktb.gov.tr/TR-44104/izmir-efes-muze-mudurlugu.html), [Ayasuluk Kalesi](https://muze.gov.tr/muze-detay?distId=MRK&sectionId=IAO01)
- **Bolu Orman Gölleri Rotası** Abant Gölü, Gölcük ve Yedigöller. [Abant Gölü Millî Parkı](https://bolge9.tarimorman.gov.tr/Sayfalar/Detay.aspx?TermId=dcbda54d-586f-4170-8f13-9bd6f4df4eed&TermSetId=368e785b-af33-487d-a98d-c11d5495130b&UrlSuffix=203), [Gölcük Tabiat Parkı](https://bolge9.tarimorman.gov.tr/Menu/55/Bolu-Golcuk-Tabiat-Parki), [Yedigöller](https://bolu.gov.tr/yedigoller-milli-parki)
- **Göbeklitepe’den Balıklıgöl’e** Göbeklitepe, Şanlıurfa Arkeoloji Müzesi ve Balıklıgöl. [Göbeklitepe](https://www.muze.gov.tr/muze-detay?DistId=SGT&SectionId=SGT01), [Şanlıurfa Arkeoloji Müzesi](https://muze.gov.tr/muze-detay?distId=SUM&sectionId=SUM02), [Şanlıurfa Valiliği](https://www.sanliurfa.gov.tr/balikligol2)

## Görseller

Temsili gezi görselleri yerleşik ImageGen ile üretildi ve `public/images/` altında JPEG olarak kaydedildi. Örnek işletmeler kartlarda ayrıca işaretlenir.

- `kapadokya.jpg` için Göreme’de gün doğumu, sağda sıcak hava balonları ve solda başlık için boşluk içeren panoramik bir seyahat fotoğrafı istendi.
- `goreme.jpg`, `teras.jpg`, `magara-otel.jpg`, `kahve.jpg`, `kas.jpg` ve `istanbul.jpg` için Göreme Açık Hava Müzesi, Kapadokya teras restoranı, mağara oteli, kahve terası, Kaş kıyısı ve Galata manzarası içeren altı panelli fotoğraf dizisi istendi.
- `sapanca.jpg`, `sapanca-kahvalti.jpg` ve `sapanca-konaklama.jpg` için Sapanca Gölü kıyısı, açık havada Türk kahvaltısı ve gölü gören bir butik konaklama bahçesini gösteren üç ayrı temsili seyahat fotoğrafı istendi.
- `sapanca-nevras.jpg` ve `sapanca-richmond.jpg` için göle yukarıdan bakan bir kahvaltı terası ve gün batımında göl kıyısında bir otel bahçesi istendi. Görseller işletmelerin gerçek fotoğrafları değildir.
- Bursa ve Selçuk görselleri için tarihî cami, han, türbe, antik kent, müze ve bazilika sahneleri istendi. Bolu ve Şanlıurfa görselleri için üç göl manzarası, Göbeklitepe, bir arkeoloji müzesi galerisi ve Balıklıgöl istendi. On iki JPEG, durak kimlikleriyle `public/images/` altında kaydedildi.

## Lisans

Proje [MIT Lisansı](./LICENSE) ile yayımlanır. Adres verisinin kaynak bildirimi ve lisansı [TurkiyeAPI lisans dosyasında](./location-data/LICENSE-TurkiyeAPI.txt) yer alır.
