# NEWKANKASITLE V4 — GÖRSEL TASARIM GÜNCELLEMESİ

Bu sürüm EA verileri, Kanka Spor gazetesi, Kanka Akışı, Cloudflare D1 paylaşım sistemi ve 15 gün saklama kuralını değiştirmez.

## Ne yenilendi?
- Ana sayfada büyük SON MAÇ skor tabelası, EA verilerinden son 5 maçlık form ve sezon özeti.
- Kadroda EA FC tarzında özgün oyuncu kartları: genel güç, görsel arka plan, mevki, komik lakap, performans rozeti ve maç/gol/asist.
- Kanka Spor gazetesi galibiyet, beraberlik, mağlubiyet ve özellikle farklı galibiyet/ağır mağlubiyette farklı görsel kimliğe sahip.
- Kanka Akışı daha gerçek bir sosyal paylaşım ekranına benziyor: fan hesapları için mevcut futbol görsellerinden avatarlar, kullanıcı rumuz avatarı, @hesaplar, yorumlar ve paylaşım metnini kopyalama düğmesi.
- Mobilde 6 sabit sekmeli alt menü; masaüstünde 6 üst menü öğesi.
- Dekoratif animasyon eklenmedi.

## GÜNCELLEME ZIP (önerilen)
1. GitHub Desktop uygulamasını açın, Newkankasitle deposunu seçin.
2. Repository > Show in Explorer ile proje klasörünü açın.
3. Bu ZIP'in içindeki dosya/klasörleri projenin kök dizinine KOPYALAYIN. Aynı adla bulunan dosyalara üzerine yazma onayı verin.
4. ÖNEMLİ: `visual-v4.css` yeni dosyadır ve kök dizinde olmalıdır. `scripts/build.mjs` dosyası yeni CSS'in `dist` içine kopyalanması için güncellenmiştir.
5. GitHub Desktop > Commit to main > Push origin.
6. Cloudflare Pages otomatik deploy bittiğinde https://newkankasitler.pages.dev/ adresini açın.
7. Eski stil görünüyorsa telefonda sekmeyi yenileyin, bilgisayarda Ctrl+F5 deneyin.

## Cloudflare yapılandırması
- Mevcut Cloudflare Pages yapılandırması aynı: Build command: `npm run build`, output directory: `dist`.
- Yeni D1 veritabanı, yeni secret veya ücretli servis GEREKMİYOR.
- Fotoğraflar değişmedi. Dilerseniz mevcut `player-1.jpg` ... `player-6.jpg` ile `stadium.jpg` dosyalarını eskisi gibi aynı adlarla değiştirebilirsiniz.
- Güncelleme ZIP'i fotoğraf içermez. Böylece kendi fotoğraflarınız korunur.
- `functions`, `lib`, `schema.sql`, `TRIBUN_WRITE_KEY`, `TRIBUN_DB` değişmeden kalmalıdır.

## Kontrol listesi
- Ana sayfa: son maç ve 5 harfli form
- Günün Gazetesi: skor sonucuna göre kapak; önceki sayılar; haber açılıyor
- Sosyal Medya: tweet benzeri görünüm; yorum/payılaşım çalışıyor
- Hakkımızda / Kadro: EA oyuncu kartları ve oyuncu sayısı
- Form Grafiği: maç sonuçları
- Galeri: fotoğraflar
- Sıralamalar: eskisi gibi GOL / ASİST / RATING (değişmedi)

## Test notu
29 mevcut otomatik test; 1440, 810, 390, 345 px ekranlarla örnek EA verili yerel tarayıcı önizlemesi başarılı. Canlı Cloudflare yayını ancak GitHub'a güncelleme gönderildiğinde doğrulanabilir.
