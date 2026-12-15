/* NEWKANKASITLE V5: player honors, press-room and interactive 3D result cards.
 * Uses the existing verified EA snapshot. No extra API calls, external libraries or DB tables.
 */
(function (root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const num = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const val = (value, fallback = '—') => num(value) === null ? fallback : Number(value).toLocaleString('tr-TR');
  const resultFor = match => match?.dnf ? 'D' : ['G','B','M'].includes(match?.result) ? match.result :
    num(match?.goals) !== null && num(match?.conceded) !== null ? (match.goals > match.conceded ? 'G' : match.goals < match.conceded ? 'M' : 'B') : '?';
  const resultNames = {G:'GALİBİYET',B:'BERABERLİK',M:'MAĞLUBİYET',D:'MAÇ TAMAMLANMADI','?':'MAÇ SONUCU'};
  const positionNick = {forward:'CEZA SAHASI MÜDÜRÜ',midfielder:'ORTA SAHA PATRONU',defender:'KALE ÖNÜ BEKÇİSİ',goalkeeper:'KALE ANAHTARI'};
  // Confirmed by the team. Never infer a photo from an EA roster index.
  const playerPortraits = Object.freeze({
    'aykent':'player-1.jpg','aykente':'player-1.jpg',
    'kargaroff':'player-2.jpg',
    'silentparadisse':'player-3.jpg',
    'loudparadise':'player-4.jpg',
    'hoffentlich':'player-5.jpg','llhoffentlichll':'player-5.jpg','llhoffentlıchll':'player-5.jpg',
    'phantasorisk':'player-6.jpg'
  });
  function photoFor(name) {
    const key = String(name ?? '').normalize('NFC').trim().toLowerCase();
    return playerPortraits[key] ? './'+playerPortraits[key] : null;
  }
  const legacyNick = {
    kargaroff:'CEZA SAHASI MUHTARI', silentparadisse:'ASİST BAKANI', aykente:'PAS BÜROKRATI',
    loudparadise:'SON SES FORVET', jewellerbey:'ALTIN AYAK', corci2137:'SÜRPRİZ KOZ',
    '45m3l8uvyj8r':'SAVUNMA DUVARI','45m3l8uyyj8r':'SAVUNMA DUVARI', phantasorisk:'GİZLİ SİLAH'
  };
  function nickname(player) {
    const key = String(player?.name || '').toLocaleLowerCase('tr-TR');
    if (legacyNick[key]) return legacyNick[key];
    if ((num(player?.assists) ?? 0) >= 7) return 'ASİST BAKANI';
    if ((num(player?.goals) ?? 0) >= 10) return 'CEZA SAHASI MUHTARI';
    if ((num(player?.motm) ?? 0) >= 2) return 'MANŞETİN SAHİBİ';
    return positionNick[String(player?.position || '').toLowerCase()] || 'SOYUNMA ODASININ JOKERİ';
  }
  function badges(player) {
    const out = [];
    const add = (icon, label, kind, description) => out.push({ icon, label, kind, description });
    const goals = num(player?.goals), assists = num(player?.assists), motm = num(player?.motm);
    const played = num(player?.played), rating = num(player?.rating), tackles = num(player?.tacklesMade);
    const passes = num(player?.passesMade), overall = num(player?.overall);
    if (goals !== null && goals >= 10) add('⚽','GOL MAKİNESİ','gold',`${val(goals)} gol`);
    else if (goals !== null && goals >= 5) add('🥅','GOLÜN ADRESİ','gold',`${val(goals)} gol`);
    if (assists !== null && assists >= 7) add('🎯','ASİST BAKANI','blue',`${val(assists)} asist`);
    else if (assists !== null && assists >= 3) add('🪄','PAS SİHİRBAZI','blue',`${val(assists)} asist`);
    if (motm !== null && motm >= 2) add('🏆','MVP AVCISI','gold',`${val(motm)} maçın adamı`);
    else if (motm === 1) add('⭐','MANŞETLİK OYUNCU','gold','1 maçın adamı');
    if (rating !== null && played !== null && played >= 3 && rating >= 7) add('👑','SAHANIN PROFESÖRÜ','purple',`${rating.toLocaleString('tr-TR',{maximumFractionDigits:1})} ortalama puan`);
    if (tackles !== null && tackles >= 15) add('🛡️','MÜDAHALE USTASI','green',`${val(tackles)} müdahale`);
    if (passes !== null && passes >= 200) add('🧠','PAS FABRİKASI','blue',`${val(passes)} pas`);
    if (overall !== null && overall >= 80) add('💎','80+ KULÜBÜ','purple',`${val(overall)} genel güç`);
    if (played !== null && played >= 15) add('🔋','DEMİRBAŞ','green',`${val(played)} maç`);
    if (out.length === 0) {
      add(played === 0 ? '⏳' : '🤝', played === 0 ? 'İLK MAÇ BEKLENİYOR' : 'SOYUNMA ODASI', 'muted',
        played === 0 ? 'Henüz maç kaydı yok' : `${val(played)} maç`);
    }
    return out.slice(0,5);
  }
  function hash(value) {
    let h = 2166136261;
    for (const c of String(value)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function matchLabel(m) {return `${m?.goals ?? '—'} : ${m?.conceded ?? '—'}`;}
  // V6+ interview bank: one question from each angle, adapted to match outcome.
  // The questions are humorous responses to real EA scores, not fabricated match events.
  const choices = {
    bigG: {
      reaction: [
        ['Hocam fark açıldı, ne oldu böyle?', 'Biz de tabelaya bakıp bir süre sessiz kaldık. Güzel günmüş, bozmayalım.'],
        ['Bu kadar farklı galibiyete hazır mıydınız?', 'Ben sadece üç puan diye gelmiştim. Meğer toplu paket varmış.'],
        ['Skor tabelasında bir arıza olabilir mi?', 'İki defa kontrol ettik. Bu kez arızalı olan şüphelerimizmiş.'],
        ['Hocam bu fark gerçek mi?', 'Ekran görüntüsünü aldık. İnternet tarihine bir belge bıraktık.'],
        ['Bu maçın başlığını nasıl atardınız?', 'Başlığa gerek yok, skorun kendisi bağırıyor.'],
        ['Bu sonuç özgüveni yükseltir mi?', 'Özgüven yükseldi, şimdi onu şarj cihazına bağlamaya çalışıyoruz.'],
        ['Rakibe bir mesajınız var mı?', 'Kötü günler geçer. Bizim için de sürpriz oldu, yanlış anlamasınlar.'],
        ['Maç sonu sevinciniz neden bu kadar sessizdi?', 'Yanlış maçın skoruna bakıyoruz sandık. Önce emin olmak istedik.'],
        ['Hocam sahada büyük fark var, şaşkın mısınız?', 'Şaşkınlık değil bu; yıllık mutluluk kotamızı tek maçta kullandık.'],
        ['Kulüp tarihine geçecek bir akşam mı?', 'Tarihe geçer mi bilmem, grupta sabitlenen mesaj belli.']
      ],
      analysis: [
        ['Bu oyunun sırrı neydi?', 'Sırrı bir daha bulabilirsek söyleyeceğiz. Şu an araştırıyoruz.'],
        ['Taktik tahtasında ne değişti?', 'Tahtayı temizledik, herhalde mesele eski yazılardaymış.'],
        ['Goller gelince plan bozuldu mu?', 'Bizim plan iki pas üst üste yapmaktı. Devamı tamamen sürpriz.'],
        ['Bu performansın teknik açıklaması nedir?', 'Teknik ekip hâlâ videoyu ağır çekimde izliyor. Kendimize inanamadık.'],
        ['Oyuncular maça nasıl hazırlandı?', 'Her zamanki gibi girdiler. Bu kez oyun da bizimle geldi.'],
        ['Bu farkı yaratan detay neydi?', 'Tabeladaki rakamlar bizim lehimize değişti. Detay dediğin budur.'],
        ['Hocam oyun planı kusursuz muydu?', 'Kusursuz kelimesini fazla kullanmayalım, oyun duyar da geri alır.'],
        ['İstatistikler hakkında ne düşünüyorsunuz?', 'Bugün hesap makinesini sevdik. Normalde aramız pek iyi değildir.'],
        ['Takımın ritmi nereden geldi?', 'Biri doğru tuşa bastı, kim olduğunu bulursak ödül vereceğiz.'],
        ['Bu maçtan hangi taktik dersi çıktı?', 'Aynı şeyi tekrar yapmayı deneyeceğiz ama ne yaptığımızı henüz bulamadık.']
      ],
      aftermath: [
        ['Soyunma odasında kutlama var mı?', 'Önce internetin kesilmediğine emin olalım, sonra seviniriz.'],
        ['Bu sonuçtan sonra hedef büyüdü mü?', 'Şimdilik hedef ekran görüntüsünü grup sohbetinden silmemek.'],
        ['Galibiyet primi konuşuldu mu?', 'Prim yok, herkes kendi bağlantı ücretini ödüyor.'],
        ['Başkan tebrik etti mi?', 'Mesaj yazdı, biz hâlâ ekran görüntüsünü büyütüp okuyoruz.'],
        ['Bir sonraki maçta da aynı skor mu bekleniyor?', 'Bu dileği yüksek sesle söylemeyelim, oyun duymasın.'],
        ['Taraftara ne söylemek istersiniz?', 'Bugünü kaydedin. İleride haklı çıkmak için lazım olabilir.'],
        ['Takım grubunda ilk mesaj neydi?', 'Birileri skoru yanlış okuduğunu düşündü. Hâlâ itiraz ediyor.'],
        ['Gece nasıl bitecek?', 'Kutlama kısa. Yarın yine kendi seviyemize dönme riskimiz var.'],
        ['Şampiyonluk konuşmaları başladı mı?', 'Grubun bir kısmı başladı, teknik ekip telefonu sessize aldı.'],
        ['Bu zaferin anısına ne yapılacak?', 'Kupamız yok, en azından WhatsApp grubunun fotoğrafını değiştirebiliriz.']
      ]
    },
    G: {
      reaction: [
        ['Hocam üç puan geldi, yorumunuz?', 'Üç puanı gördük, hemen cebimize koyduk. Birileri geri istemeden.'],
        ['Maç bitti, ilk his nedir?', 'Skoru kaydetmeden oyundan çıkmayalım, ilk düşüncem bu.'],
        ['Bu galibiyet sürpriz oldu mu?', 'Taraftara değil, bizim birkaç oyuncuya oldu.'],
        ['Son düdükte ne hissettiniz?', 'Biri yanlışlıkla yeni maç başlatmasın diye herkesin elini tuttuk.'],
        ['Tek gollü fark güven veriyor mu?', 'Farkın büyüklüğüne değil, puanın cebe girip girmediğine bakıyoruz.'],
        ['Hocam yüzünüz gülüyor, sebep belli mi?', 'Uzun zamandır puan tablosu bize bu kadar nazik davranmıyordu.'],
        ['Galibiyet sonrası ilk açıklamanız?', 'Maç bitti mi? Güzel. O zaman kazandığımızı söyleyebilirim.'],
        ['Bu üç puan ne anlama geliyor?', 'Grubun sohbetinde 24 saatlik barış anlaşması demek.'],
        ['Bugün kimleri tebrik edeceksiniz?', 'Takımı, bağlantıyı ve sinirlerine hâkim kalan herkesi.'],
        ['Skoru görür görmez ne yaptınız?', 'Bir an yanlış kulübün hesabına baktığımı düşündüm.']
      ],
      analysis: [
        ['Galibiyeti neye bağlıyorsunuz?', 'Oyunun bizi bu kez sevmesine. Gönül işlerine karışamıyoruz.'],
        ['Maç planı tuttu mu?', 'Plan vardı, sonuç da geldi. İkisi arasında bağlantı kurmaya çalışıyoruz.'],
        ['Bugün hangi detay belirleyiciydi?', 'Bizim attığımız gollerin rakibinkinden fazla olması, detaylar arasında öne çıktı.'],
        ['Hücum hattına bir notunuz var mı?', 'Gol atınca sevinmek serbest, ama ekranı kapatmayın.'],
        ['Savunma ve hücum dengesini nasıl buldunuz?', 'Dengemizi bazen kaybediyoruz; bugün maç bitince geri bulduk.'],
        ['Sisteminiz nihayet çalıştı mı?', 'Böyle kesin konuşmayalım, gelecek maç yine aynı sistemi kullanacağız.'],
        ['Hocam takım birbirini anladı mı?', 'En azından maçın sonucunda aynı fikirdeyiz.'],
        ['Bugün oyunu iyi okudunuz mu?', 'Tabelayı çok iyi okuduk. Saha içi analiz biraz daha zaman alacak.'],
        ['Rakibin planına karşı ne yaptınız?', 'Biz kendi planımızı uygulamakla meşguldük; güzel tesadüf oldu.'],
        ['Bu performans standart olacak mı?', 'Standart kelimesini duyunca oyuncuların interneti yavaşlıyor.']
      ],
      aftermath: [
        ['Soyunma odasındaki hava nasıl?', 'Herkes bir anda taktiği kendi bulmuş gibi davranıyor.'],
        ['Bu sonuç taraftarı nasıl etkiler?', 'Gruba beş saniye içinde on beş mesaj düşer.'],
        ['Bir sonraki maç için söz verir misiniz?', 'Söz vermek kolay, bağlantıyı koparmamak daha zor.'],
        ['Kulüp başkanı galibiyete ne dedi?', 'Duygusal bir an yaşadı, sonra hemen bütçeyi hatırladı.'],
        ['Kutlama ne kadar sürecek?', 'Yeni maç aramasına basana kadar. Çok uzun sürmez.'],
        ['Takımın moralini nasıl koruyacaksınız?', 'Skoru masaüstü duvar kâğıdı yapmayı düşünüyoruz.'],
        ['Sıradaki rakibe mesajınız?', 'Bugünkü sonuç bizim için de şaşırtıcı, korkmanıza gerek yok.'],
        ['Grup sohbetinde barış sağlandı mı?', 'Maç sonrası en az sekiz dakika kimse kimseye kızmadı. Rekor olabilir.'],
        ['Taraftar bu galibiyeti hak etti mi?', 'Bunca mağlubiyeti izleyenden galibiyeti esirgemek olmazdı.'],
        ['Röportajı burada bitirelim mi?', 'Lütfen. Kazanmışken fazla soru riskli.']
      ]
    },
    B: {
      reaction: [
        ['Hocam birer puan, yeterli mi?', 'Herkes bir şey aldı. Biz en azından anlatacak malzeme aldık.'],
        ['Bu beraberlik size ne hissettirdi?', 'Ne sevindik ne üzüldük. Tam karar verememiş gibiyiz.'],
        ['İki takım da güldü mü?', 'Gülme işini maç sonu sohbetine bıraktık.'],
        ['Bir puan kazanç mı kayıp mı?', 'Tartışma devam ediyor, oylamada da berabere kaldık.'],
        ['Hocam tabelada eşitlik var, yorum?', 'En azından kimse tek başına suçlanamıyor.'],
        ['Bu sonuç sürpriz miydi?', 'Bizde her sonuç biraz sürpriz kategorisine giriyor.'],
        ['Beraberlik soyunma odasını nasıl etkiledi?', 'Herkes farklı bir maçı izlemiş gibi konuştu.'],
        ['Sonuç sizi tatmin etti mi?', 'Tatmin kelimesini bir sonraki galibiyette kullanmak istiyoruz.'],
        ['Beraberlikten sonra ilk cümleniz ne oldu?', 'Gördüğünüz gibi iki taraf da maçtan ayrılmak istemedi.'],
        ['Bu maçı nasıl hatırlayacağız?', 'Kazanmadık ama kaybetmiş gibi de davranmak zorunda değiliz.']
      ],
      analysis: [
        ['İki takım da neden üstünlük kuramadı?', 'Tabelanın taraf tutmama kararı kesinleşti.'],
        ['Skor neden eşitlendi?', 'Futbolun matematik kısmı bugün fazla demokratikti.'],
        ['Planınızda ne eksikti?', 'Bir puanı ikiye çevirecek düğmeyi bulamadık.'],
        ['Taktik açıdan alınacak ders nedir?', 'Eşit sonuç için bu kadar tartışmaya gerek yokmuş.'],
        ['Hocam maçta denge neden bozulmadı?', 'Denge bozulsa daha çok soruya maruz kalacaktık, böyle iyi.'],
        ['Bu karşılaşmada kim üstün geldi?', 'Kâğıt üzerinde puanları eşit yazan görevli.'],
        ['Hücum için plan ne olacak?', 'Gelecek maç eşitliği bozacak kadar gol bulmaya çalışacağız.'],
        ['Bu puanın teknik açıklaması var mı?', 'İki takımın da sonuç üzerinde aynı miktarda söz hakkı olmuş.'],
        ['Rakibi çözebildiniz mi?', 'Maçı çözemeden bitirdik, rakibi sonra konuşuruz.'],
        ['Taktik tahtasında ne yazıyor?', 'Bir puan. Yanına soru işareti koyduk.']
      ],
      aftermath: [
        ['Beraberlikten çıkarılan ders nedir?', 'Gol farkı sıfır olunca WhatsApp tartışmaları eşitlenmiyor.'],
        ['Bu sonuçtan memnun musunuz?', 'Memnuniyet oranını maç sonu gruba soracağız. Riskli bir karar.'],
        ['Bir sonraki karşılaşma için mesajınız?', 'Bir puan daha konuşmamak için elimizden geleni yapacağız.'],
        ['Taraftar puanı nasıl karşıladı?', 'Kimse emin değil. Alkışla sitem arası bir ses duyduk.'],
        ['Başkan bu eşitliği nasıl değerlendirdi?', 'En azından puan sıfır değil deyip telefonu kapattı.'],
        ['Takım grubunda kavga çıkar mı?', 'Puanları bölüştük ama fikirleri bölüştüremedik.'],
        ['Sonraki maçta neyi değiştireceksiniz?', 'Skorun iki tarafında farklı rakamlar görmeye çalışacağız.'],
        ['Bu maçın manşeti ne olmalı?', 'Kazanan yok, açıklama yapan çok.'],
        ['Bir puan için kutlama var mı?', 'Pastaya bütçe ayırmadık. Bir emoji göndermekle yetindik.'],
        ['Taraftara son sözünüz?', 'Şimdilik kavga etmeyin, galibiyet gelirse birlikte edersiniz.']
      ]
    },
    zeroB: {
      reaction: [
        ['Hocam 0-0 bitti, gol nerede kaldı?', 'Golü aradık ama sanırım yanlış adrese gitmiş.'],
        ['Golsüz beraberliği nasıl yorumluyorsunuz?', 'Tabelayı temiz bırakmayı başardık. Fazla temiz.'],
        ['Neden kimse gol atmadı?', 'İki takım da tabelaya saygı göstermiş.'],
        ['Bu maçın özeti nedir?', 'Sıfırın iki farklı tarafta aynı anda görünmesi.'],
        ['Hocam taraftar gol bekliyordu...', 'Biz de bekliyorduk. Bekleme salonunda tanıştık.'],
        ['Skor kağıdına yazacak bir şeyiniz var mı?', 'İki sıfır yan yana gelince de sonuç sayılıyor.'],
        ['Maç sonu duygu durumu nasıl?', 'Biraz sessiz. Tabela da bize eşlik ediyor.'],
        ['Bu sonucu bir kelimeyle anlatın?', 'Bekleyiş.']
      ],
      analysis: [
        ['Gole neden ulaşamadınız?', 'Gol düğmesi menüde vardı ama etkinleştiremedik.'],
        ['Savunma mı başarılıydı, hücum mu eksikti?', 'İkisi arasında taraf tutmadan toplantıyı bitirelim.'],
        ['Hücum planınız neydi?', 'Topu kaleye yaklaştırmak. Ayrıntıda sorun yaşadık.'],
        ['Hocam taktikler 0-0 için mi hazırlandı?', 'Hayır ama maç da bizimle aynı fikirde değilmiş.'],
        ['Rakip kaleye gitmek için plan nedir?', 'Önce doğru yönü bulacağımızdan emin olacağız.'],
        ['Bu maçta gelişme var mıydı?', 'En azından skor değişmediği için hesaplama hatası çıkmadı.'],
        ['Gol pozisyonlarını değerlendirebildiniz mi?', 'İstatistik ekranında göremediğimiz şeyleri uydurmayalım.'],
        ['Taktik tahtasında sayı var mı?', 'Evet, kocaman bir sıfır. Yanında bir tane daha.']
      ],
      aftermath: [
        ['Golsüz gecenin ardından plan ne?', 'Bir sonraki maçta tabelanın kullanılmasını rica edeceğiz.'],
        ['Taraftar bu maçtan ne kazandı?', 'Sabır. Çok miktarda sabır.'],
        ['Basın toplantısı niye bu kadar kısa?', 'Goller kısa olunca sorular da kısa olmalı diye düşündük.'],
        ['Bir sonraki maçta gol sözü var mı?', 'Söz yok, ama dilek kutusuna yazdık.'],
        ['Takımın morali nasıl?', 'Puanı aldık, eğlenceyi sonraki maça sakladık.'],
        ['Bu maça özel bir anı kalır mı?', 'Evet. Ekran görüntüsünde fazla rakam yok.'],
        ['Hocam taraftara ne anlatacaksınız?', 'Bazen futbol konuşmadan da maç bitebiliyor.'],
        ['Kulüp hesabından paylaşım gelecek mi?', 'Bir sıfır emojisi, sonra bir tane daha.']
      ]
    },
    bigM: {
      reaction: [
        ['Hocam tabela biraz ağır, açıklamanız?', 'Tabelayı geçici olarak kapatmayı düşündük. Kumanda yokmuş.'],
        ['Bu farkı nasıl yorumluyorsunuz?', 'Farkı yorumlamıyoruz, fark bizi yorumluyor.'],
        ['Maç sonrası niye herkes sessiz?', 'Bu skordan sonra kelimeler saklanacak yer arıyor.'],
        ['Hocam skorun tamamını gördünüz mü?', 'İlk yarısını gördüm, gerisini moralim kaldırmadı.'],
        ['Bu sonucun bir adı var mı?', 'Var ama kulübün aile dostu sitesine yazamayız.'],
        ['Taraftara bir açıklama borçlu musunuz?', 'Borç çok, şu an taksitlendirmeye çalışıyoruz.'],
        ['Bu maç kabus gibi miydi?', 'Kâbusun güzel tarafı uyanmaktır. Burada skor kaydedilmiş.'],
        ['Bu kadar fark bekliyor muydunuz?', 'Biz farkı taktik tahtasında bekliyorduk, tabelada değil.'],
        ['Hocam sonuç ağır mı?', 'Tartıya koyduk, tartı da istifa etti.'],
        ['Yenilgiden sonra en zor an neydi?', 'Maç özetini atlamadan kapatmaya çalışmak.']
      ],
      analysis: [
        ['Savunmada neler yaşandı?', 'Top geldi, biz de kendimizi tanıtmaya çalıştık. Fırsat olmadı.'],
        ['Hocam fark neden büyüdü?', 'Bizim hesabımızda bir matematik problemi var gibi görünüyor.'],
        ['Teknik ekip nerede hata arıyor?', 'Önce doğru maçın dosyasını açıp açmadığımıza bakıyoruz.'],
        ['Taktik plan niçin işlemedi?', 'Plan kâğıt üzerinde çok güzeldi. Kâğıdı sahaya süremedik.'],
        ['Bu kadar gol yiyince ne yapılır?', 'Önce gol saymayı bırakıp takım arkadaşlarını sayarsın.'],
        ['Maçtan hangi ders çıkarıldı?', 'Tabelanın sağ tarafını daha az kullanmak gerektiği.'],
        ['Savunma hattına ne söyleyeceksiniz?', 'Bu akşam birbirinize fazla mesaj atmayın. Dinlenin.'],
        ['Rakip nasıl bu kadar etkili oldu?', 'Etkili oldukları kesin. Ayrıntıyı rakibe sorarsanız daha mutlu cevap verirler.'],
        ['Sistem değişikliği gündemde mi?', 'Şu anda tek değiştirmek istediğimiz son maç ekranı.'],
        ['Hocam bu maçın analizi ne kadar sürer?', 'Skorun her rakamına ayrı toplantı yaparsak sabahı bulur.']
      ],
      aftermath: [
        ['Taraftar bu sonuca ne diyor?', 'Grup sessizleşti. Birileri sadece maçın bittiğini teyit ediyor.'],
        ['Rövanş için planınız nedir?', 'Önce bu maçın bildirimini sessize alacağız.'],
        ['Başkanın ilk tepkisi neydi?', 'Toplantının bağlantısını istedi. Kimse göndermedi.'],
        ['Takım grubunda son durum nedir?', 'Birileri çevrim içi görünüyor ama kimse yazmıyor.'],
        ['Bu yenilginin ardından ceza olacak mı?', 'En ağır ceza maçın skorunu açıklamak.'],
        ['Röportajı kısa tutabilir miyiz?', 'Hayatımda ilk kez bir basın mensubuyla aynı fikirdeyim.'],
        ['Sonraki maçta hedef ne?', 'Önce skor ekranına bakabilmek. Sonra büyük hedefleri konuşuruz.'],
        ['Kulüp hesabından açıklama gelecek mi?', 'Taslak hazır: Görüldü, üzülündü, devam ediliyor.'],
        ['Bu sonucu unutacak mısınız?', 'İsterdim ama EA kayıt tutuyor.'],
        ['Taraftara bir söz verecek misiniz?', 'Söz yerine kulaklıkları çıkarıp birkaç dakika sessiz kalacağız.']
      ]
    },
    M: {
      reaction: [
        ['Hocam mağlubiyet sonrası ilk sözünüz?', 'Tabelayı gördüm. Başka sorunuz var mı?'],
        ['Bu yenilgi canınızı sıktı mı?', 'Canımızı sıkmak için sıraya giren çok şey var, bu da aralarına katıldı.'],
        ['Maçı tek cümleyle nasıl anlatırsınız?', 'Bir puan bile alamadık ama konuşacak çok bahanemiz var.'],
        ['Son düdükten sonra ilk düşünceniz?', 'Bir sonraki maça geç tuşu nerede?'],
        ['Sizce hak edilmiş bir sonuç mu?', 'Sonuç gerçek, gerisini grupta tartışacağız.'],
        ['Mağlubiyetten sonra moraliniz nasıl?', 'Morali şarja taktık; henüz yüzde birde.'],
        ['Bu maçın acısı ne zaman geçer?', 'Sonraki maç kazanırsak hemen, kaybedersek belirsiz.'],
        ['Hocam kaybettiniz, ne diyorsunuz?', 'Kayıt sisteminde hata yoksa, evet.'],
        ['Maç sonu kameraya niye bakmıyorsunuz?', 'Kamera da skor tabelasını görüyor olabilir.'],
        ['Üzgün müsünüz, kızgın mısınız?', 'Seçenekleri işaretlemek yerine bir maç daha oynamak istiyoruz.']
      ],
      analysis: [
        ['Bugünkü oyunu nasıl değerlendirirsiniz?', 'Kendimize puan vermedik, EA zaten yeterince vermiştir.'],
        ['Bu sonucun sorumlusu kim?', 'Takım arkadaşlığı gereği henüz kimseyi etiketlemiyoruz.'],
        ['Hocam neler eksikti?', 'En az bir gol fazlası. Detaylı raporu sonra paylaşacağız.'],
        ['Taktik tahtası ne gösteriyor?', 'Doğru uygulansaydı ne olabileceğini. Çok güzel bir tablo.'],
        ['Hücumda neyi değiştirmeyi düşünüyorsunuz?', 'Son maç menüsünü açınca yüzümüzün düşmemesini.'],
        ['Rakip mi güçlüydü, siz mi kötüydünüz?', 'Bu iki seçeneği aynı anda işaretlemek istemiyoruz.'],
        ['Defans mı hücum mu konuşulacak?', 'Önce kulaklıkların sesini azaltacağız, sonra konuşuruz.'],
        ['Oyuncularınız ders aldı mı?', 'Dersin yoklaması sonraki maçta yapılacak.'],
        ['Hatanın tekrarını nasıl önleyeceksiniz?', 'Tekrar butonuna basmayı bir süre erteleyebiliriz.'],
        ['Oyuncu değişikliği gündemde mi?', 'Önce herkes kendi yerini hatırlasın, sonra bakarız.']
      ],
      aftermath: [
        ['Bir sonraki maç için umut var mı?', 'Umut var. Zaten maç başlat butonuna yeniden bastık.'],
        ['Taraftarın tepkisini bekliyor musunuz?', 'Grup sohbetinde yazıyorlar, bildirimleri kapatmadık.'],
        ['Başkanla görüştünüz mü?', 'Gördük ama telefonu açıp açmadığı konusu hâlâ belirsiz.'],
        ['Soyunma odasında neler konuşuldu?', 'Önce kimse konuşmadı, sonra herkes aynı anda konuştu.'],
        ['Rövanş için mesajınız nedir?', 'Rövanşı konuşmadan önce yeniden maç bulmamız lazım.'],
        ['Taraftar bu akşam ne yapsın?', 'Maç bildirimlerini kapatsın ama takımı kapatmasın.'],
        ['Takım içi toplantı yapılacak mı?', 'Yapılacak; ilk gündem maddesi maçı unutmanın yolları.'],
        ['Kriz masası kuruldu mu?', 'Bizim grup zaten sürekli kriz masası olarak çalışıyor.'],
        ['Yönetimin sabrı kaldı mı?', 'Yönetimin de oyuncu olduğu takımda sabır ölçümü yapılmıyor.'],
        ['Son olarak söylemek istediğiniz?', 'Bu mikrofonu bir galibiyette de görmek istiyoruz.']
      ]
    },
    D: {
      reaction: [
        ['Hocam bu maç neden yarım kaldı?', 'EA kaydında tamamlanmamış görünüyor; dosyamızı açık tutuyoruz.'],
        ['Bu skora ne diyebiliriz?', 'Maç tamamlanmadığı için hüküm vermek istemiyoruz.'],
        ['Karşılaşma hakkında açıklamanız var mı?', 'Önce tam maç kaydını görmemiz gerek.'],
        ['Hocam yarım kalan maç nasıl hissettiriyor?', 'Bir cümlenin ortasında internetin kesilmesi gibi.'],
        ['Sonuç resmileşti mi?', 'Şu an elimizde yalnızca EA kaydının işaretlediği durum var.'],
        ['Gecenin özeti nedir?', 'Cümlenin sonunu getiremedik.']
      ],
      analysis: [
        ['Maçın değerlendirmesi yapılacak mı?', 'Önce bitmiş bir karşılaşma bulalım.'],
        ['Taktik analiz hazır mı?', 'Tamamlanmamış maçın raporuna son nokta koyamıyoruz.'],
        ['Oyuncular ne öğrenecek?', 'En azından karşılaşma sonuna kadar kalmanın değerini.'],
        ['İstatistiklere güvenebilir miyiz?', 'Şu anda maçın tamamlanmadığı bilgisiyle yetinelim.'],
        ['Bu maçın filmi var mı?', 'Film yarıda kesilmiş. Devam sahnesini bekliyoruz.'],
        ['Skor yorumu yapmak doğru mu?', 'Oynanmamış bölüm için yorum yaparsak kulüp tarihine bilim kurgu yazılır.']
      ],
      aftermath: [
        ['Taraftara mesajınız var mı?', 'Bir sonraki karşılaşmanın tamamlanması dileğiyle.'],
        ['Rövanş ne zaman?', 'Önce bu hikâyenin bir sonunu bulalım.'],
        ['Başkan bir açıklama yapacak mı?', 'Önce maçın bittiğine dair belge istiyor.'],
        ['Gelecek maçtan beklenti nedir?', 'Son düdüğü duyabilmek. Mütevazı ama önemli hedef.'],
        ['Bu maçın manşeti ne olsun?', 'Devamı bir sonraki bağlantıda.'],
        ['Son sözünüz?', 'Burada bitirelim. En azından röportaj tamamlanmış olsun.']
      ]
    }
  };
  // One from each category avoids three near-identical questions in a single interview.
  // The usedQuestions set prevents repeats across the latest five match interviews.
  function pressQuestions(match, usedQuestions = new Set()) {
    const code = resultFor(match);
    const diff = (num(match?.goals) ?? 0) - (num(match?.conceded) ?? 0);
    const key = code === 'D' ? 'D' : code === 'B' && match?.goals === 0 && match?.conceded === 0 ? 'zeroB'
      : code === 'G' && diff >= 3 ? 'bigG'
      : code === 'M' && diff <= -3 ? 'bigM'
      : choices[code] ? code : 'D';
    const pool = choices[key];
    const id = String(match?.id || `${match?.opponent || ''}${match?.timestamp || ''}${match?.goals ?? ''}:${match?.conceded ?? ''}`);
    return Object.entries(pool).map(([topic, pairs], groupIndex) => {
      const seed = hash(`${id}:${key}:${topic}:${groupIndex}`);
      let selected = pairs[seed % pairs.length];
      for (let offset = 0; offset < pairs.length; offset++) {
        const pair = pairs[(seed + offset) % pairs.length];
        if (!usedQuestions.has(pair[0])) { selected = pair; break; }
      }
      usedQuestions.add(selected[0]);
      return {question:selected[0],answer:selected[1]};
    });
  }
  const engine = {badges,nickname,photoFor,resultFor,resultNames,pressQuestions,hash,matchLabel,esc};
  root.newkankaExtras = engine;
  if (typeof document === 'undefined') return;

  const pressRoot = document.getElementById('pressRoom');
  const pressTabs = document.getElementById('pressTabs');
  const pressContent = document.getElementById('pressContent');
  const stage = document.getElementById('match3dStage');
  const stageFilters = document.getElementById('match3dFilters');
  const stageCounter = document.getElementById('match3dCounter');
  const stagePrev = document.getElementById('match3dPrev');
  const stageNext = document.getElementById('match3dNext');
  const stageHint = document.getElementById('match3dHint');
  const safeTime = seconds => {
    const t = Number(seconds);
    return Number.isFinite(t) && t > 0 ? new Date(t*1000).toLocaleDateString('tr-TR', {timeZone:'Europe/Istanbul', day:'numeric',month:'long',year:'numeric'}) : 'Tarih belirtilmemiş';
  };
  let matches = [], pressIndex=0, group='ALL', cardIndex=0, flipped=false;
  const selected = () => group === 'ALL' ? matches.slice(0,5) : matches.slice(0,5).filter(m => m.result === group);
  function renderPress() {
    if (!pressRoot || !pressTabs || !pressContent) return;
    if (matches.length === 0) {
      pressTabs.innerHTML='';
      pressContent.innerHTML='<p class="press-wait">EA maç verileri geldiğinde mikrofonlar açılacak.</p>';
      return;
    }
    pressIndex=Math.min(pressIndex,Math.min(4,matches.length-1));
    const subset=matches.slice(0,5);
    pressTabs.innerHTML=subset.map((m,i)=>`<button type="button" class="press-tab" data-press-match="${i}" aria-pressed="${i===pressIndex}"><span>MAÇ ${i+1}</span><strong>${esc(matchLabel(m))}</strong></button>`).join('');
    const usedQuestions = new Set();
    const interviews = subset.map(m => pressQuestions(m, usedQuestions));
    const m=subset[pressIndex], result=resultFor(m);
    pressContent.dataset.result=result;
    pressContent.innerHTML=`<div class="press-scoreline"><div><span class="press-status">${esc(resultNames[result])}</span><span class="press-date">${esc(safeTime(m.timestamp))}</span></div>`+
      `<strong>${esc(matchLabel(m))}</strong><small>NEWKANKASITLE – ${esc(m.opponent || 'Rakip')}</small></div>`+
      `<div class="press-conference">${interviews[pressIndex].map((qa,i)=>`<div class="press-item"><button type="button" class="press-question" data-press-q="${i}" aria-expanded="${i===0}"><span class="press-q-icon">S${i+1}</span><span>${esc(qa.question)}</span><span class="press-chevron" aria-hidden="true">＋</span></button><div class="press-answer" ${i===0?'':'hidden'}><span class="press-speaker">🎙️ MİKROFONDA</span><p>${esc(qa.answer)}</p></div></div>`).join('')}</div>`;
  }
  function renderStage() {
    if (!stage || !stageFilters || !stageCounter || !stagePrev || !stageNext) return;
    stageFilters.innerHTML=[['ALL','TÜMÜ'],['G','GALİBİYET'],['B','BERABERLİK'],['M','MAĞLUBİYET']].map(([key,label])=>{
      const count=key==='ALL'?Math.min(matches.length,5):matches.slice(0,5).filter(m=>m.result===key).length;
      return `<button type="button" data-3d-filter="${key}" aria-pressed="${group===key}" ${count?'':'disabled'}>${label} <span>${count}</span></button>`;
    }).join('');
    const entries=selected();
    if (!entries.length) {
      stage.innerHTML='<p class="match3d-empty">EA maçları geldiğinde 3D skor kartları burada görünecek.</p>';
      stageCounter.textContent='0 / 0';stagePrev.disabled=true;stageNext.disabled=true;
      if(stageHint)stageHint.textContent='';
      return;
    }
    cardIndex=Math.max(0,Math.min(cardIndex,entries.length-1));
    const match=entries[cardIndex], code=resultFor(match);
    stageCounter.textContent=`${cardIndex+1} / ${entries.length}`;
    stagePrev.disabled=entries.length<2;stageNext.disabled=entries.length<2;
    if(stageHint)stageHint.textContent='Kartın üzerine dokun veya tıkla. Bir kez çevirince maç dosyasını görebilirsin.';
    stage.innerHTML=`<button type="button" class="match3d-card ${flipped?'is-flipped':''}" data-result="${esc(code)}" aria-label="${esc(matchLabel(match))}, ${esc(match.opponent||'Rakip')}. Kartı çevirmek için tıkla." aria-pressed="${flipped}"><span class="match3d-inner">`+
      `<span class="match3d-face match3d-front"><span class="match3d-micro">NEWKANKASITLE / 3D SKOR ARENASI</span><span class="match3d-result">${esc(resultNames[code])}</span><span class="match3d-score">${esc(matchLabel(match))}</span><span class="match3d-teams"><b>NEWKANKASITLE</b><em>VS</em><b>${esc(match.opponent || 'Rakip')}</b></span><span class="match3d-field"><span class="match3d-midline"></span><span class="match3d-center-circle"></span></span><span class="match3d-reveal">KARTI ÇEVİR ↻</span></span>`+
      `<span class="match3d-face match3d-back"><span class="match3d-micro">MAÇ DOSYASI / EA FC CLUBS</span><span class="match3d-back-icon" aria-hidden="true">${code==='G'?'🏆':code==='B'?'🤝':code==='M'?'🧤':'📋'}</span><strong>${esc(resultNames[code])}</strong><span class="match3d-back-score">${esc(matchLabel(match))}</span><span class="match3d-back-opponent">${esc(match.opponent || 'Rakip')}</span><span class="match3d-back-date">${esc(safeTime(match.timestamp))}${match.dnf?' · DNF':''}</span><span class="match3d-reveal">SKOR TABLASINA DÖN ↻</span></span>`+
      `</span></button>`;
    if (window.eliteMatchDetails) window.eliteMatchDetails(match);
  }
  if(pressTabs) pressTabs.addEventListener('click', event=>{
    const btn=event.target.closest('[data-press-match]');if(!btn)return;
    pressIndex=Number(btn.dataset.pressMatch);renderPress();
  });
  if(pressContent) pressContent.addEventListener('click', event=>{
    const btn=event.target.closest('[data-press-q]');if(!btn)return;
    const answer=btn.nextElementSibling;
    const shouldOpen=answer.hasAttribute('hidden');
    answer.toggleAttribute('hidden',!shouldOpen);btn.setAttribute('aria-expanded',String(shouldOpen));
  });
  if(stageFilters) stageFilters.addEventListener('click', event=>{
    const btn=event.target.closest('[data-3d-filter]');if(!btn || btn.disabled)return;
    group=btn.dataset['3dFilter'] || btn.getAttribute('data-3d-filter');cardIndex=0;flipped=false;renderStage();
  });
  if(stagePrev) stagePrev.addEventListener('click',()=>{const n=selected().length;if(!n)return;cardIndex=(cardIndex-1+n)%n;flipped=false;renderStage();});
  if(stageNext) stageNext.addEventListener('click',()=>{const n=selected().length;if(!n)return;cardIndex=(cardIndex+1)%n;flipped=false;renderStage();});
  if(stage) stage.addEventListener('click', event=>{
    const card=event.target.closest('.match3d-card');if(!card)return;
    flipped=!flipped;card.classList.toggle('is-flipped',flipped);card.setAttribute('aria-pressed',String(flipped));
  });
  function setMatches(snapshot) {
    if (!Array.isArray(snapshot?.matches)) return;
    const priorId=matches[pressIndex]?.id;
    matches=snapshot.matches.filter(m=>m&&num(m.goals)!==null&&num(m.conceded)!==null).slice(0,10);
    const index=matches.findIndex(m=>priorId&&m.id===priorId);
    pressIndex=index>=0?Math.min(index,4):0;
    const entries=selected();if(!entries.length){group='ALL';cardIndex=0;}
    cardIndex=0;flipped=false;renderPress();renderStage();
  }
  window.addEventListener('newkanka:club-data',event=>setMatches(event.detail?.snapshot));
  if(window.__newkankaClubSnapshot) setMatches(window.__newkankaClubSnapshot.snapshot);
  else if(location.protocol==='file:') setMatches({matches:[
    {id:'226694270580497',timestamp:1796164938,opponent:'tembel fc',goals:5,conceded:0,result:'G'},
    {id:'226768086680472',timestamp:1796163831,opponent:'BL U20',goals:0,conceded:5,result:'M'},
    {id:'224864694480017',timestamp:1796082283,opponent:'LazVeGaz',goals:3,conceded:2,result:'G'},
    {id:'sample-draw',timestamp:1796081041,opponent:'ARKADAŞ FC',goals:2,conceded:2,result:'B'},
  ]});
  else {renderPress();renderStage();}
})(typeof window === 'undefined' ? globalThis : window);
