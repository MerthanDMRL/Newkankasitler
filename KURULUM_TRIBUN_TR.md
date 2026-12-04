# Newkankasitle · Kanka Akışı (Cloudflare Pages + ücretsiz D1)

Bu güncelleme mevcut EA FC maç entegrasyonunu, gazeteyi, haberleri, kadroyu ve galeriyi değiştirmez. `#tribun-akisi` altında tweet benzeri (resmî X/Twitter bağlantısı olmayan) bir köşe ekler.

## Bu sürümde neler var?
- EA'nın son 3 doğrulanmış maçından KargaFanı, VARdaUyuyan gibi fan hesaplarıyla otomatik kısa gönderiler.
- Günün değişen tribün mesajı (sunucu isteği gerektirmez).
- Takım arkadaşlarının kullanıcı adı ile yazdığı 15 gün saklanan gönderiler ve gönderilerin altına yorumlar.
- Takım paylaşım şifresi olmadan mesaj gönderilemez. Paylaşılan tüm gönderiler herkese açık olarak okunabilir.
- Gönderiler 15 gün sonunda ilk ziyaret veya ilk yeni mesaj sırasında veritabanından da silinir.
- Mesaj uzunluğu sınırları ve rumuz başına basit hız sınırı.
- D1 hazırlanmamış olsa bile haber, gazete ve EA bölümleri çalışmaya devam eder; şifreli yorumlar geçici kapalıdır.

## En az Cloudflare derleme kullanmak için sırayla yap

### 1) Cloudflare'da veritabanı aç (henüz GitHub'a kod yükleme)
- https://dash.cloudflare.com/ hesabına giriş yap.
- **D1 SQL database** bölümünü bul. Panelde **Storage & Databases > D1** veya **Workers & Pages > D1 SQL Database** yolunda olabilir.
- **Create database** seçeneğiyle `newkankasitle-tribun` adında ücretsiz D1 oluştur.
- Yeni veritabanının **Console / Query** alanına gir.
- Bu ZIP içindeki `schema.sql` dosyasının tamamını kopyalayıp SQL olarak **Execute** et.

### 2) D1'i Cloudflare Pages projesine bağla
- Cloudflare **Workers & Pages** > yayınlanan Pages projen (`newkankasitler`) > **Settings**.
- **Bindings > Add binding > D1 database** seç.
- Variable name alanını **birebir** `TRIBUN_DB` yap.
- Veritabanı olarak `newkankasitle-tribun` seç, kaydet.
- Eğer Production/Preview seçimi varsa önce Production için bağla.

### 3) Takım şifresini Cloudflare'da gizli değişken olarak belirle
- Aynı Pages projesinde **Settings > Variables and Secrets > Add**.
- Variable name: `TRIBUN_WRITE_KEY`
- Secret/value: yalnızca takım arkadaşlarının bileceği 16+ karakterli, tahmin edilmesi zor bir parola.
- Varsa **Encrypt / Secret** seçeneğini işaretle. Şifreyi GitHub'a, HTML'ye veya buradaki sohbete yazma.
- Production için etkinleştir. Parolanın sadece takım üyelerinde olması önemlidir; rumuz doğrulaması yapmıyoruz.

### 4) Proje dosyalarını GitHub'a gönder (tek derleme)
- ZIP'i **Tümünü Ayıkla** ile çıkar.
- GitHub Desktop > Repository > Show in Explorer ile Newkankasitle klasörünü aç.
- ZIP'in içindeki dosya ve klasörleri, aradaki alt klasörü eklemeden, projenin köküne kopyala.
- Aynı isimli dosyaları değiştir. Özellikle `index.html`, `tribun.js`, `tribun-engine.mjs`, `functions/api/tribun.js`, `scripts/build.mjs` ve `_routes.json` gelmeli.
- GitHub Desktop > **Commit to main** > **Push origin**.
- Cloudflare Pages bağlı GitHub deposundan kendi kendine derleme başlatır. Artık her paylaşım yeni bir site derlemesi gerektirmez.

### 5) Test
- https://newkankasitler.pages.dev/api/tribun adresini aç.
- `{"ok":true,"configured":true,"posts":[]}` gibi bir yanıt beklenir.
- `configured:false` = D1 bağlantısı eksik.
- `503` = D1 tablosu veya uygulama ayarı sorunlu; Cloudflare Function loglarını incele.
- Sitede **Kanka Akışı** bölümüne git. Rumuz, mesaj, takım şifresi gir. Bir yorum ve bir paylaşım gönder.
- Sonra tarayıcıyı yenile; mesaj hâlâ duruyorsa kalıcı kayıt çalışıyor.

## Ücretlendirme ve içerik güvenliği
D1 Workers Free kapsamında başlangıç için uygundur: günlük 5 milyon satır okuma, günlük 100 bin satır yazma, toplam 5 GB D1 depolama, hesap başına 10 DB; Workers Free ayrıca 100 bin fonksiyon isteği/gün sınırı içerir. Ücretli pakete geçmezsen aşımda işlev kısıtlanır, otomatik ücretli hesaba dönüşmez.

Ek mesajlar sitenin yeniden yayınlanmasını gerektirmez; yalnızca veritabanı isteklerini kullanır. İnternette herkese açık bir site olduğundan telefon, e-posta, özel yazışmalar ve diğer kişisel bilgileri yorumlarda paylaşmayın. Ekip şifresini koruyun. Ortak şifre kimlik kanıtı değildir; takım üyeleri birbirinin rumuzunu kullanabilir. Gerekirse ikinci aşamada moderasyon/silme paneli ve kişi bazlı giriş eklenebilir.

Resmî kaynaklar:
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/pages/functions/bindings/
- https://developers.cloudflare.com/d1/get-started/
