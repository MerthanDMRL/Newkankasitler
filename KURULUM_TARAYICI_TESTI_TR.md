# EA tarayıcı bağlantı testi (CORS)

Bu paket sadece üç EA API bağlantısını ziyaretçinin tarayıcısından okuma iznini test eder. Ana site ve D1 veritabanı değişmez.

## Kurulum

1. GitHub Desktop uygulamasında Newkankasitler / main deposunu aç. `Changes` bölümünde kaydedilmemiş değişiklik varsa önce kontrol et. Ardından Fetch origin ve gerekirse Pull origin yap.
2. Bu ZIP içindeki `ea-tarayici-testi.html` dosyasını projenin ANA klasörüne, `index.html` dosyasının yanına kopyala.
3. ZIP içindeki `scripts/build.mjs` dosyasını projede `scripts/build.mjs` üzerine kopyala. `scripts` klasörünü `scripts/scripts` diye iç içe koyma.
4. GitHub Desktop: Commit to main > Push origin.
5. Cloudflare Pages Production yayını başarılı olduğunda telefonunda (gerekirse mobil veriyle) `https://newkankasitler.pages.dev/ea-tarayici-testi.html` aç.
6. `Üç bağlantıyı test et` butonuna bas. `Sonucu kopyala` ile sonuçları ChatGPT'ye gönder.

## Yorumlama

- Üçü BAŞARILI: EA tarayıcıdan CORS ile okunabiliyor; bunun üzerine farklı bir otomatik güncelleme akışı tasarlanabilir. Bu test henüz D1'e veri yazmaz.
- Üçü CORS / AĞ: JavaScript'in EA yanıtını okuması engellenmiş olabilir. F12 > Console'da CORS hatasını kontrol et. EA adresinin yeni sekmede açılması tek başına CORS izni anlamına gelmez.
- HTTP 403: EA doğrudan isteği reddetmiş. Tarayıcı en azından durum kodunu okuyabilmiş.
- ZAMAN AŞIMI: Tarayıcı veya EA erişimi yanıt vermemiş.

Bu test yalnızca 3 GET isteği yapar, D1'e kayıt veya EA'ya giriş bilgisi göndermez. Tarayıcılar CORS güvenlik politikasını kendileri uygular; bu test onu atlatmaz.
