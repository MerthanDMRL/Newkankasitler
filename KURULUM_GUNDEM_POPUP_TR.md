# NEWKANKASITLE — Kulüp Gündemi Popup Güncellemesi

Bu güncelleme **V5 üzerine** kurulacak. Veritabanı, EA bağlantısı, fotoğraflar ve mevcut menü korunur.

## Yükleme
1. `Newkankasitle_V6_Gundem_Popup_Guncelleme.zip` dosyasını ayıkla.
2. GitHub Desktop > **Repository > Show in Explorer** ile Newkankasitle repo klasörünü aç.
3. ZIP içindeki `index.html`, `gundem-popup.css`, `gundem-popup.js`, `gundem-kadro.webp` ve `scripts/build.mjs` dosyalarını **ZIP'teki klasör yapısını koruyarak** buraya kopyala. `index.html` ve `scripts/build.mjs` eski dosyaların üzerine yazılacak.
4. GitHub Desktop > **Commit to main** > **Push origin**.
5. Cloudflare Pages > Deployments > üretim yayınının başarılı olduğunu doğrula.
6. Sitenin ana adresini **yeni sekmede** aç. Pop-up görünür. Kapatınca aynı sekmede yenilemede tekrar açılmaz; yeni sekmede açılır. Sağ alt köşedeki `Kulüp Gündemi` ile tekrar açabilirsin.

## Özellikler
- Kulüp gündemi açılır penceresi sitenin ilk açılışında otomatik gösterilir.
- Kullanıcının yüklediği kadro fotoğrafı doğrudan kullanılır; optimize edilmiş `.webp` uzantılı yeni bir kopyası eklenmiştir.
- `×`, `Kapat`, `Esc` ve dışarı tıklama ile kapanır. Mobilde içeriği kaydırarak okuyabilirsin.
- `Sosyal Medyaya Git` bağlantısı `#tribun-akisi` bölümüne yönlendirir.
- Bir kez kapatıldığında aynı sekmede yenilemeyle tekrar açılmaz. Yeni sekmede veya sonraki ziyarette açılır.
- Sadece statik dosyalar: D1/EA fonksiyonlarını veya ücretli kullanımı değiştirmez.
- Fotoğraf yenilemek için `gundem-kadro.webp` dosyasını aynı isimle değiştir; `player-*.jpg` dosyaları korunur.

## Not
Bu paket yalnızca V5'in ilgili yeni sürümünden üretildi. Canlı GitHub deposunda V5 dışında özel değişiklikler yapıldıysa `index.html` üzerine yazmadan önce bunları karşılaştır.
