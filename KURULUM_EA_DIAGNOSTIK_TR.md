# Newkankasitle - EA Baglanti Diagnostigi (V6 yama)

Bu ZIP yalnizca iki kod dosyasini degistirir:

- `functions/api/club.js`
- `lib/ea.mjs`

Mevcut V6 acilis haberi, futbolcu fotograflari, roportaj, D1 veritabani ve
15 gunluk yorum silme islevleri degismez.

## Yayinlama

1. GitHub Desktop'ta Current Repository `Newkankasitle` ve branch `main` secili olsun.
2. Changes alaninda kaydedilmemis degisiklik varsa kontrol et.
3. Fetch origin; cikarsa Pull origin.
4. Bu ZIP'in icindeki `functions` ve `lib` klasorlerini mevcut proje klasorune
   kopyala, ayni isimli iki dosyayi degistir.
5. Commit to main ve Push origin yap.
6. Cloudflare Production deploy basarili olunca yeni kod etkili olur.

## Test

Telefon mobil veriyle veya sertifika hatasi olmayan baglantida su adresi ac:

https://newkankasitler.pages.dev/api/club?debug=1

Yanittaki `debug` alanina bak:

- `state: updated` ve `stale` yok => Yeni EA verisi basariyla alindi.
- `state: fresh-cache` => 30 dakikalik taze veri onbellekte.
- `state: fetch-failed` => Simdi EA'dan alinmaya calisildi ama basarisiz oldu.
- `state: cooldown` => Son EA hatasindan sonra 10 dakikalik koruma devrede.
- `lastError: overall: HTTP 403; members: HTTP 403; ...` => EA erisimi engellenmis olabilir.
- `lastError: ... timeout` => EA istekleri 9 saniyede tamamlanamiyor.
- `lastError: ... response format` => Veri bicimi degismis olabilir.

`data.fetchedAt` son BASARILI EA veri cekilis saatini (UTC) gosterir.
Turkiye saati icin 3 saat ekle.

Bu yama son basarili istatistikleri silmez. Yeni bir EA baglantisi garanti etmez;
ama hatayi gorunur kilip tarayici benzeri istek basliklarini gunceller.
Ayni sayfayi art arda yenilemek bekleme suresini asmaz.
