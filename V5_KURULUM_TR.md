# NEWKANKASITLE V5 — Basın Toplantısı, Rozetler, 3D Skor ve Fotoğraf Eşleştirmesi

## Güncellemeyi yayınlama
1. **Newkankasitle_V5_Guncelleme.zip** dosyasını ayıkla.
2. GitHub Desktop > Repository > Show in Explorer ile `Newkankasitle` klasörünü aç.
3. ZIP'in içindeki **index.html, extras-v5.js, extras-v5.css, live-data.js, scripts/build.mjs** dosyalarını, ZIP'teki klasör düzenini koruyarak mevcut projeye kopyala. Aynı isimli dosyaları değiştir.
4. GitHub Desktop > Commit to main > Push origin.
5. Cloudflare Pages Deployments bölümünde yeni yayının başarıyla tamamlanmasını doğrula.
6. Siteyi telefonda yenile; Günün Gazetesi altında Basın Toplantısı, Form Grafiği altında 3D Skor Arenası görünür.

## Değişmeyenler
EA veri kaynağı, 3 sıralama, gazete ve Kanka Akışı'nın 15 gün sonra silinmesi, D1 ayarları, paylaşım şifresi ve fotoğraf dosyaları değişmez. Başka ücretli hizmet ya da yeni veritabanı gerekmiyor.

## Onaylanan fotoğraf eşleşmeleri (sabit)
- player-1.jpg: aykentE / aykent
- player-2.jpg: Kargaroff
- player-3.jpg: Silentparadisse
- player-4.jpg: Loudparadise
- player-5.jpg: Hoffentlich
- player-6.jpg: PhantasoRisk

Oyuncu kartları fotoğrafı isme göre bulur, EA'daki sıralamaya göre değil. Fotoğrafı olmayan oyuncuda başka oyuncunun görseli kullanılmaz; NK kartı görünür. `Hoffentlich` mevcut EA oyuncu listesinde yoksa bu fotoğraf yalnızca galeride görünür.

## İşlevler
- Gazete: son EA maçlarından basın toplantısı, farklı skorlara göre esprili soru-cevaplar. Sorulara dokunup cevabı açabilirsin.
- Oyuncular: EA istatistiğine göre değişen birden fazla lakap/rozet, detay istatistik kartlarında da görünür.
- Form Grafiği: sonuç türüne göre filtrelenebilen 3D maç kartları. Ön/arka yüzü döndürmek için karta dokun; Önceki/Sonraki ile gezin.
- Animasyon yalnızca 3D kartı kullanıcı dokununca döndürmek için uygulanır; diğer sayfa efektleri değişmedi.
