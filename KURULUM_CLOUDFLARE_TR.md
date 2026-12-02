# NEWKANKASITLE — Cloudflare Pages (Ücretsiz)

## Amaç
EA FC kulüp ID **2434404**, platform **common-gen5**. Maç sonuçları, kadro ve sıralamalar otomatik kontrol edilir. Kullanıcı her maçtan sonra ZIP yüklemez. Site haberleri ve galeri değişmeden korunur.

**Önemli:** EA API resmî ve garantili değildir. Canlı veri, Cloudflare ağından EA'ya erişim olup olmamasına bağlıdır. Önce kurulum sonrası `/api/club` test edilecek.

## 1. GitHub dosyalarını güncelle
- GitHub Desktop üzerinden mevcut `MerthanDMRL/Newkankasitle` deposunu aç.
- Bu ZIP'in içindeki **bütün dosya ve klasörleri** depo ana klasörüne kopyala ve mevcut aynı adlı dosyaları değiştir.
- `functions/` ve `lib/` klasörleri depo kökünde bulunmalı. Eski `netlify/` klasörü ve `netlify.toml` Cloudflare için gerekli değildir; istersen depodan sil.
- GitHub Desktop: **Commit to main**, ardından **Push origin**.

## 2. Cloudflare Pages aç (ücretsiz)
1. `https://dash.cloudflare.com/` → **Workers & Pages** → **Create** → **Pages** (arayüzde adı değişmiş olabilir).
2. **Connect to Git**, sağlayıcı **GitHub**, depo `MerthanDMRL/Newkankasitle`.
3. Proje adı `newkankasitle` (müsait değilse farklı isim). Branch **main**.
4. Framework preset: **None**. Build command: **npm run build**. Build output directory: **dist**. Root directory: boş.
5. **Save and Deploy**. Ücretsiz plan seç. Ücretli Workers/Pages planına geçme.
6. Yayında `https://<proje-adin>.pages.dev` açıldığında site görünmeli.
7. `https://<proje-adin>.pages.dev/api/club` açıldığında JSON veri dönmesi beklenir. `ok: true` = EA'dan en az bir doğrulanmış alan geldi. `503` = EA bağlantısı henüz çalışmıyor. `404` = Pages Functions dağıtıma eklenmedi: projenin kökünde `functions/api/club.js` var mı ve GitHub'dan build oldu mu kontrol et.

## 3. Aylık ücretsiz bütçeyi nasıl koruyoruz?
- Cloudflare Pages Free: ayda **500** site derlemesi (2026 Aralık kaynak: Cloudflare dokümantasyonu).
- **Maç verisi için 0 yeni derleme:** Ziyaretçi siteyi açınca `/api/club` çağrılır. Cloudflare mümkün olduğunda **30 dakika** önbellekten döner.
- **Siteyi düzenlediğinde** GitHub'a commit & push yapınca tipik olarak **1 yeni Pages derlemesi** gerçekleşir.
- Önerilen pratik hedef: **ayda en fazla 30 manuel tasarım/haber yayını**. Bu platformun zorunlu sınırı değil; rahat kullanım için tavsiyedir.
- Pages Functions, Workers Free kotasına dahildir (günlük **100.000** istek hakkı). Her sayfa ziyaretinde yaklaşık bir dinamik veri isteği olur; sayfa açık kaldığında 5 dakikada bir tekrar kontrol edilir. `_routes.json` sayesinde HTML/görseller Workers kotasını tüketmez.
- Ücretsiz sınırların aşılması durumunda işlevler hata verebilir veya yayınlar durabilir. Cloudflare hesabı ve plan ayarlarından sınırları izle.

## Önemli teknik ayrıntılar
- Bu kurulumda ek Cloudflare KV veritabanı açman gerekmiyor. Cache API kullanılıyor; önbellek **veri merkezine özel**, geçici ve gerektiğinde silinebilir. Kalıcı maç arşivi garantisi yok.
- EA veri uç noktaları resmî API değildir. EA erişimi reddederse istatistikler güncellenmez. Ekranda örnek veriler canlı olarak etiketlenmez.
- Yalnız ana sayfa **tek HTML** de olsa, canlı otomatik veri için `functions/api/club.js` ve `lib/` klasörleri gerekli.
- Mevcut Netlify sitesi etkilenmez. Cloudflare yeni `*.pages.dev` adresini verir; Netlify `*.netlify.app` adresini birebir taşıyamazsın.
- Haber veya galeri değişikliğinde kod/dosyalar GitHub'a güncellenir. EA maçları kod değişikliği olmadan güncellenebilir.

## Klasör yapısı
```
Newkankasitle/
  index.html
  _routes.json  # Yalniz /api/club dinamik, diger sayfalar statik ucretsiz
  live-data.js
  stadium.jpg
  player-1.jpg ... player-6.jpg
  functions/
    api/
      club.js
  lib/
    ea.mjs
    normalize.mjs
  scripts/
    build.mjs
  tests/
    normalize.test.mjs
    cloudflare.test.mjs
  package.json
```

## Veri yenileme gerçekte ne zaman?
Maç sonuçları her ziyaretçi siteyi açtığında veya sayfa açıkken 5 dakikada bir kontrol edilir; CDN üzerinden EA servisine **yaklaşık 30 dakikada bir**, kullanım olan veri merkezinde yeni talep yapılır. **Bu, kesintisiz arka plan Cron servisi değildir.** EA yanıtı ve cache süresi garanti edilmez. Netlify gibi kullanım kredisi satın alma gerekmez; ücretsiz kota sınırlarına uyulur.
