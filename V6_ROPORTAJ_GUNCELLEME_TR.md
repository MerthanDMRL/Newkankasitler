# NEWKANKASITLE V6 — Röportaj Soru/Cevap Güncellemesi

Bu güncelleme mevcut V6 açılış haberini korur ve maç sonu basın toplantısı için soru-cevap çeşitliliğini artırır.

## Değişenler
- 192 farklı esprili soru-cevap çiftinden oluşan havuz (V6'daki mevcut esprilerin beğenilenleri de korundu).
- Sonuçlara göre: farklı galibiyet, normal galibiyet, beraberlik, 0-0, farklı mağlubiyet, normal mağlubiyet ve tamamlanmayan maç.
- Her röportajda üç farklı açıdan birer soru seçilir (skor değerlendirmesi / saha içi / maç sonrası).
- EA'nın gösterdiği son beş maç arasında sorular birbirini tekrarlamaz.
- Bir maçın soruları sayfa her yenilendiğinde rastgele değişmez; aynı maç için sabit kalır.
- Yeni API, Cloudflare D1 tablosu, ücretli servis veya fotoğraf gerekmez.

## Kurulum — iş bilgisayarında
1. GitHub Desktop'ta Newkankasitle deposunu aç.
2. Changes kısmında kaydedilmemiş değişiklik varsa önce kontrol et.
3. Fetch origin yap; Pull origin görünürse ona da bas. Ev bilgisayarından gönderdiğin güncellemeler insin.
4. Bu ZIP'i aç; içindeki dosya ve klasörleri GitHub'daki proje ana klasörüne kopyala. Aynı dosyaları değiştir.
5. Commit to main, ardından Push origin yap.
6. Cloudflare Pages yeni sürümü otomatik yayımlar.

## Notlar
- ZIP, önceki V6'nın açılış haberi dosyalarını da kapsar. Önceki V6'yı henüz yüklemediysen de tek seferde yükleyebilirsin.
- extras-v5.js dosyasının adı teknik uyumluluk için aynen korundu; içeriği V6 için güncellendi.
- Fotoğraflar, EA fonksiyonları, D1 yorum verileri ve şifren değişmez.
