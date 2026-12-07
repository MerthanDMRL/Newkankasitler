NEWKANKASITLE - EA GITHUB BAGLANTI TESTI (DUZELTILMIS)

NEDEN YENIDEN TEST EDILIYOR?
Onceki GitHub Python testinde Sec-Fetch-Site, Sec-CH-UA basliklari yoktu.
Referer da www.ea.com idi. FC27 icin belgelenen Python istemci bunlari
farkli sekilde kullaniyor. Eski testten kesin "GitHub erisemez" sonucu cikmaz.

BU ZIP NE YAPAR?
- Sadece eski GitHub Actions testini duzeltir.
- Ana siteyi, yorumlari, D1 veritabanini veya EA onbellegini degistirmez.
- Siteye veya GitHub repoya EA verisi KAYDETMEZ.
- EA'dan az sayida genel/kamusal GET istegi yapar.

KURULUM:
1. GitHub Desktop > Fetch origin, gerekiyorsa Pull origin.
2. ZIP'i ayikla; .github ve scripts ve tests klasorlerini
   mevcut Newkankasitler repo klasorune kopyala.
3. GitHub Desktop > Commit to main > Push origin.
4. GitHub Actions > EA FC Baglanti Testi > Run workflow > main > Run workflow.
5. Cikan Takim/Oyuncular/Maclar OK veya HATA satirlarini gonder.

BEKLENEN OLASILIKLAR:
- 3/3 OK -> Ucretsiz otomatik senkronizasyon icin gercek bir yol var.
- Profile A 403, B 200 -> Referer veya diger fetch basliklari onemli.
- Profile A ve B 403 -> GitHub datacenter IP/istemci erisimi de
  reddediliyor olabilir. Kacinma yontemleri denemek yerine izinli
  yerel/sahipli veri aktarimina gecilmeli.

GUVENLIK:
- Sifre veya token ekleme.
- Tek seferlik elle test; otomatik zamanlayici yok.
- Test sonucunu almadan eski verileri silme veya mevcut site kodunu degistirme.
