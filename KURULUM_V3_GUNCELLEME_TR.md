# NEWKANKASITLE V3 — MANSET + MENU + OYUNCU KARNELERI

## Ne degisti?
1. Kanka Spor Gazetesi, farkli mac sonuc tipleri icin 100'den fazla yeni ve sabit (mac kimligine gore) mansete sahip.
2. Ust ve alt menu su sirada: Ana Sayfa, Gunun Gazetesi, Sosyal Medya, Hakkimizda, Form Grafigi, Galeri.
3. Maclar bolumune son 10 macin form grafigi eklendi. EA verisiyle otomatik guncellenir.
4. Daha onceki GOL KRALLIGI, ASIST KRALLIGI ve EN YUKSEK RATING kutularinin duzeni ve hesabi ayni kaldirildi.
5. Bu uc kutunun altinda her oyuncu icin kisisel sezon karnesi eklendi.
   Gosterilenler: oynanan mac, gol, asist, sut basari orani, yapilan pas, mudahale,
   ortalama puan, macin adami, kirmizi kart ve kart basliginda genel guc/mevki.
   Gosterilmeyenler: pas basari orani, mudahale basari orani, gol yemeden tamamlanan mac, galibiyet yuzdesi.
6. D1, takim sifresi, sosyal medya, 15 gunluk temizlik ve fotograf galerisi degismedi.

## GUNCELLEME ZIP'INI KURULUM
1. Indirdigin GUNCELLEME zip dosyasini "Tumunu Ayikla" ile ac.
2. GitHub Desktop > Repository > Show in Explorer sec.
3. ZIP icindeki index.html, live-data.js, newspaper-engine.mjs, lib klasorundeki normalize.mjs
   ve tests klasorundeki test dosyalarini repo klasorunun icine ayni goreli yollarla kopyala.
   Windows "Dosyalar degistirilsin mi?" dediginde evet de.
4. GitHub Desktop > Commit to main > Push origin.
5. Cloudflare Pages GitHub baglantisi yeni surumu otomatik yayinlar.

## DIKKAT
- ZIP dosyasini tek parca haliyle GitHub deposuna koyma: acip ICINDEKI dosyalari kopyala.
- Klasor yapisini koru. Ozellikle `lib/normalize.mjs` dosyasi `lib` klasorunde kalmali.
- Fotograflara dokunulmadi. Onceki player-1.jpg vb. dosyalarin aynen kalir.
- Bu yenilikler icin yeni D1, gizli sifre veya ucretli servis gerekmiyor.
- Cloudflare'da daha onceki EA onbellegindeki eski oyuncu verileri bir sure gorunebilir.
  Yeni alanlar EA'dan siradaki basarili veri alininca doldurulur (genellikle onbellek ~30 dk).
  EA alan gondermiyorsa `—` gorunur, sifir uydurulmaz.
- EA'nin resmi olmayan public veri uclari gelecekte degisebilir; bu durumda uyarlama gerekebilir.
- Guncellemeyi yapmadan once mevcut GitHub durumuna geri donebilecegin bir commit/yedek tut.

## TEST
`npm test` ve `npm run build` komutlari basarili. Harici Cloudflare/EA canli ortamina
bu paketten yayin yapilmadi; yayinlandiktan sonra oyuncu istatistiklerini kontrol et.
