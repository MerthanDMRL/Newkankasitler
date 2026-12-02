# KANKA SPOR — Maç Sonu Gazetesi

## Nasıl çalışır?

- Var olan `/api/club` Cloudflare Pages Functions bağlantısını kullanır; ikinci veri isteği göndermez.
- Maç kaydındaki **rakip, skor, sonuç, tarih, maç ID** ile şablon tabanlı komik manşet oluşturur.
- Son 10 maç için gazete kartları, filtreler, tam haber penceresi ve paylaşılabilir bağlantı gösterir.
- Ücretli yapay zekâ API'si, veritabanı veya zamanlanmış görev kullanılmaz.
- Yeni maç için yeniden deploy gerektirmez; mevcut EA verisi yenilendiğinde gazete de yenilenir.
- EA tarafından sağlanmayan oyuncu bazında gol/asist, dakikalık maç aksiyonu ve sözde gerçek alıntılar **uydurulmaz**. Kurgusal kulis mesajları açıkça etiketlenmiştir.

## Kurulum — var olan Cloudflare Pages projesi

1. ZIP içeriğini Windows'ta **Tümünü Ayıkla** ile aç.
2. GitHub Desktop'ta `Repository → Show in Explorer` ile mevcut `Newkankasitle` depo klasörünü aç.
3. Paket içindeki bütün dosyaları ve klasörleri **aynı konumlarına** kopyala. `index.html`, `live-data.js`, `scripts/build.mjs` gibi dosyaları değiştir. `match-paper.js`, `newspaper-engine.mjs`, `tests/newspaper.test.mjs` yeni dosyalardır.
4. GitHub Desktop'a dön, `Summary` alanına `Mac sonu gazetesi eklendi` yaz; `Commit to main` ve ardından `Push origin`.
5. Cloudflare Pages bağlı olduğu için otomatik **bir** yeni derleme yapacak. `https://newkankasitler.pages.dev/#mac-gazetesi` sayfasını aç.
6. En üstte yeni gazete, altta son 10 maçın sayıları görünür. `Haberin tamamını oku` ile detay açılır; bağlantı kopyalanabilir.

## Test ve sınırlar

- `npm test` (engine + mevcut Cloudflare testleri).
- `npm run build` (Cloudflare Pages: output directory `dist`).
- Kendi HTML dosyanı bilgisayarda doğrudan açarsan gazete sadece *örnek baskı* gösterir; canlı veri Cloudflare'dan gelir.
- Ücretsiz Cloudflare Pages kullanımını tüketen işlem yalnızca GitHub'a kod gönderdiğinde yapılan derlemedir. Her maç sonucu için yeni derleme gerekmez. Dinamik `/api/club` isteği Workers Free kullanım sınırlarına tabidir.
- Kalıcı (10 maçtan daha uzun) herkese açık arşiv istenirse sonraki aşamada Cloudflare D1 gibi depolama gerekir.
