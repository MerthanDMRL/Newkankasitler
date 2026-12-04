# NEWKANKASITLE - 15 gunluk tribunun yeni surumu

Bu paket, su anda Cloudflare Pages + GitHub ile yayinda olan Newkankasitle sitesinin uzerine kurulur.
Eski siteyi silmeyin; yeni site veya veritabani olusturmayin.

## Neler degisti?
- Gazete, haber ve tribundeki tekrar eden 'kurgusal/mizah' aciklamalari temizlendi.
- Mac sonu otomatik paylasimlar KargaFani, Silentparadisse'ye Asigim, VARdaUyuyan vb. fan hesaplariyla gorunur.
- Takim uyeleri ayni sifre ve rumuz sistemiyle paylasim/yazi/yorum girmeye devam eder.
- D1'deki MANUEL paylasimlar ve yorumlar 15 gun saklanir.
- Sureyi asan kayitlar sonradan siteye ilk giren ziyaretcinin GET isteginde veya ilk yeni mesajda D1'den temizlenir.
- Silinmis/eskimis bir paylasimin yorumlari da yetim kalmaz.
- Yeni veritabani tablosu, SQL migration, zamanlanmis Worker veya ucretli hizmet gerekmiyor.
- EA istatistikleri, mac sonu gazetesi ve fotograf dosyalarinin adlari degismedi.

## En kolay guncelleme (onerilen KUCUK ZIP)
1. 'Newkankasitle_Guncelleme_15Gun_FanHesaplari.zip' dosyasini acin ve 'Tumunu Ayikla' yapin.
2. GitHub Desktop -> Repository -> Show in Explorer ile mevcut Newkankasitle deposunu acin.
3. ZIP'in ICINDEKI dosyalari projenin ana klasorune kopyalayin, ayni isimleri degistirin.
   'functions/api/tribun.js' dahil klasor yapisini koruyun.
4. GitHub Desktop -> Commit to main -> Push origin.
5. Cloudflare Pages otomatik yayina cikar. Aylik Pages build kotasindan tek bir derleme harcanir.

## Onemli: mevcut fotografi korumak
- Kucuk guncelleme ZIP'inde fotograf YOK. Mevcut fotograflariniz degismez.
- Fotograf degistirmek icin kendi yeni JPEG'inizi uygun isimle var olan dosyanin uzerine yazin:
    player-1.jpg, player-2.jpg, ..., player-6.jpg veya stadium.jpg
- GitHub Desktop -> Commit to main -> Push origin.
- JPG'ye PNG dosyasini sadece yeniden adlandirarak cevirmeyin; gorselin gercek dosya bicimi JPEG olsun.
- Goruntuler onbellekte kalirsa mobil tarayicida sekmeyi kapatip acin veya zorla yenileyin.

## D1 ve takim sifresi
- Eger yorumlar onceden calisiyorsa var olan D1 ve secret ayarlarina dokunmayin.
- Daha once ayarlamadiysaniz: Pages > Settings > Bindings -> TRIBUN_DB (D1).
- Pages > Settings > Variables and Secrets -> TRIBUN_WRITE_KEY (gizli takim sifresi).
- Mevcut tablo schema.sql ile olusturulmussa yeniden calistirmaniz gerekmiyor.
- Rumuzlar bir kimlik sistemi degildir; ortak sifreyi bilen herkes bir rumuz secebilir.

## Guncelleme sonu test
1. https://newkankasitler.pages.dev/api/tribun -> ok:true, configured:true, retentionDays:15.
2. Kanka Akisi'nda yeni fan hesaplarini gorun.
3. Takim sifresiyle deneme paylasimi ve ona yorum yazin.
4. Sayfayi yenileyin: kayit duruyor olmali.
5. https://newkankasitler.pages.dev/api/club -> ok:true; EA baglantisi aynen devam etmeli.

Tum degisiklikler Cloudflare Free sinirlari icin uygun tasarlandi. Guncellemeyi
siteye atmak yeni derleme olusturur. Yorum ve mac verileri derleme gerektirmez.
