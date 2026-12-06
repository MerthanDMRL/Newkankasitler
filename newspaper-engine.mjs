// KANKA SPOR: stable, score-aware comic newspaper, derived from EA match facts.
// Headlines are editorial wordplay: they never assert a scorer, an incident or a quote.
export const TEAM = 'NEWKANKASITLE';

function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function choose(variants, id, salt = 'title') { return variants[hash(`${id}:${salt}`) % variants.length]; }
function number(n) {
  if (n === null || n === undefined || n === '') return null;
  const val = Number(n);
  return Number.isFinite(val) && val >= 0 ? val : null;
}
function localDate(seconds) {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0
    ? new Date(n * 1000).toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Istanbul' })
    : 'Tarih bilinmiyor';
}
function plain(s) { return typeof s === 'string' ? s.trim().slice(0, 90) || 'Rakip takım' : 'Rakip takım'; }

// Each pool has >= 8 variations, even for closely related scorelines.
export const HEADLINES = {
  abandoned: [
    'MAÇIN PERDESİ ERKEN KAPANDI!', 'DÜDÜK SUSTU, SOHBET DEVAM EDİYOR!',
    'BU MAÇIN SONU BİR BAŞKA HİKÂYE!', 'TABELA VAR, TAMAMLAMA YOK!',
    'YARIM KALAN MAÇ, TAM KADRO MUHABBET!', 'MAÇ KAYDI SÜRPRİZLE BİTTİ!',
    'BU KARŞILAŞMANIN SON SAYFASI EKSİK!', 'SAHADA FİNAL YOK, TRİBÜNDE MANŞET VAR!',
    'MAÇ BİTMEDİ, GAZETE YİNE ÇIKTI!', 'ERKEN FİNAL, UZUN SOHBET!',
  ],
  bigWin: [
    'SKOR TABELASI MESAİYE KALDI!', 'GOLLER GELDİ, HESAP MAKİNESİ YETİŞEMEDİ!',
    'BUGÜN TABELADA YER KALMADI!', 'BU KEZ BAHANELER RAKİPTE!',
    'RAKİBİN GECESİNE SARI-SİYAH BİR NOKTA!', 'TOP AĞLARLA FAZLA SAMİMİ OLDU!',
    'FARK AÇILDI, SOYUNMA ODASI ŞENLENDİ!', 'BÜYÜK FARK, DAHA BÜYÜK MUHABBET!',
    'BUGÜN ŞAKA DEĞİL, SKOR KONUŞTU!', 'BU SKORUN EKRAN GÖRÜNTÜSÜ ALINSIN!',
    'NEWKANKASITLE TABELAYA İMZASINI ATTI!', 'GOL FESTİVALİNE GİRİŞ SERBEST!',
  ],
  cleanWin: [
    'BİR GOL, ÜÇ PUAN, SIFIR TELAŞ!', 'KALE KAPALI, KEYİFLER AÇIK!',
    'GOLÜ ATTIK, KİLİDİ VURDUK!', 'BUGÜN KALEDE ZİYARETÇİ KABUL EDİLMEDİ!',
    'ÜÇ PUANIN YANINDA SIFIR GOL İKRAM!', 'SAVUNMA BUGÜN İZİN VERMEDİ!',
    'TEK GOLLE BÜYÜK İŞ!', 'AZ GOL, TAM MUTLULUK!',
    'RAKİP ANAHTARI BULAMADI!', 'KISA SKOR, UZUN SEVİNÇ!',
  ],
  tightWin: [
    'SON DÜDÜĞE KADAR KALPLER YORULDU!', 'ÜÇ PUAN GELDİ, NABIZ DÜŞMEDİ!',
    'KIL PAYI AMA TABELADA BİZ VARIZ!', 'AZ FARKLA ÇOK BÜYÜK KEYİF!',
    'BU MAÇIN FİŞİNİ SAKLAYIN!', 'SKOR DAR, SEVİNÇ GENİŞ!',
    'RAKİPLE ARAMIZDA TEK GOLLÜK MESAFE!', 'SONU GÜZEL BİTEN GERİLİM!',
    'GALİBİYETİN BOYUTU ÖNEMLİ DEĞİL!', 'BU ÜÇ PUAN KOLAY GELMEDİ!',
  ],
  win: [
    '3 PUAN GELDİ, SOYUNMA ODASI ŞENLENDİ!', 'BUGÜN TOP DA BİZDEN YANA!',
    'GALİBİYETİN TADINA BAKTIK!', 'BİZE BİR DAHA BU TABELAYI GÖSTERİN!',
    'SAHADA İŞLER YOLUNA GİRDİ!', 'MAÇ BİTTİ, KEYİFLER BAŞLADI!',
    'KANKALAR İŞİ BİTİRDİ!', 'TRİBÜNDE KUTLAMA MESAJLARI HAZIR!',
    'TABELA GÜZEL ŞEYLER SÖYLÜYOR!', 'BUGÜN FUTBOL BİZİ SEVDİ!',
  ],
  goalFestWin: [
    'GOL DÜELLOSUNDAN BİZ ÇIKTIK!', 'SKOR KARŞILIKLI, SON SÖZ BİZİM!',
    'GOL OLDU, YİNE GOL OLDU, BİZ KAZANDIK!', 'BU MAÇTA TABELAYA MOLA YOK!',
    'BOL GOLLÜ GECENİN KAZANANI BELLİ!', 'SEYİR ZEVKİ YÜKSEK, TANSİYON DA!',
    'GOLLÜ GERİLİMDE MUTLU SON!', 'KALELER ÇALIŞTI, ÜÇ PUAN BİZE GELDİ!',
    'BU SKORA BAKARKEN ÇEKİRDEK YETMEZ!', 'GOLLER SAYILDI, GALİBİYET YAZILDI!',
  ],
  nilDraw: [
    'GOL SESİ YOK, MAÇ SONU SOHBETİ ÇOK!', 'SIFIR SIFIR: TABELA TASARRUF MODUNDA!',
    'KALELER TATİLDE MİYDİ?', '90 DAKİKALIK GOL ARAMA ÇALIŞMASI!',
    'İKİ TAKIM DA AĞLARLA TANIŞAMADI!', 'TABELA BUGÜN HİÇ YORULMADI!',
    'GOL ATMADIK, GOL DE YEMEDİK!', 'SIFIRLAR EŞİT, BAHANELER FARKLI!',
    'SKOR TABELASI UYKUYA GEÇTİ!', 'GOLLER GELECEK MAÇA KALDI!',
  ],
  goalFestDraw: [
    'BOL GOLLÜ MAÇTA KAZANAN ÇIKMADI!', 'GOLÜN BOLU, PUANIN ORTAĞI!',
    'TABELA DOLDU, PUANLAR BÖLÜNDÜ!', 'GOL DÜELLOSU BERABERE BİTTİ!',
    'BİRBİRİNE GOLLE CEVAP VERENLER KULÜBÜ!', 'HER ŞEY VAR, KAZANAN YOK!',
    'SKOR KALABALIK, PUAN BİRER!', 'GOL ŞENLİĞİNDE BERABERLİK!',
    'BU KADAR GOLE BİRER PUAN MI?', 'GOL OLDUKÇA UMUTLANDIK, SONU EŞİTLİK!',
  ],
  draw: [
    'PUANLAR PAYLAŞILDI, MUHABBET PAYLAŞILAMADI!', 'BİRER PUAN, BİN TANE YORUM!',
    'BERABERLİK GELDİ, TARTIŞMA UZATMAYA GİTTİ!', 'İKİ TARAF DA NOKTAYI KOYAMADI!',
    'TABELA ORTA YOLU BULDU!', 'KİMSE KAZANMADI, MUHABBET KAZANDI!',
    'PUANIN YARISI GELDİ, SOHBETİN TAMAMI!', 'BERABERLİK VAR, SESSİZLİK YOK!',
    'İKİ TAKIM BİR PUANDA ANLAŞTI!', 'SON SÖZÜ KİMSE SÖYLEYEMEDİ!',
  ],
  bigLoss: [
    'SAVUNMANIN KAPISI BUGÜN AÇIK KALDI!', 'SKOR SERT, SOHBET DAHA SERT!',
    'BU MAÇI UNUTMAK İÇİN YENİ MAÇ GEREK!', 'BUGÜN TABELAYA BAKMAYALIM!',
    'FARK AÇILDI, WHATSAPP GRUBU SESSİZLEŞTİ!', 'KALEYE GELENLERE İKRAM VAR SANDILAR!',
    'BU SKORU HAFIZADAN SİLME TUŞU NEREDE?', 'TABELA BUGÜN BİZE İYİ DAVRANMADI!',
    'BÜYÜK FARK, KÜÇÜK HARFLERLE YAZILACAK!', 'BU GECE SKOR SORMAYIN!',
    'SAVUNMAYA KAPICI İLANI AÇILDI!', 'SIRADAKİ MAÇTA YENİ BİR SAYFA!',
  ],
  nilLoss: [
    'GOL YOK, DERT ÇOK!', 'TABELANIN BİZİM TARAFI HAREKETSİZ!',
    'ŞUT TUŞUNA KİMSE BASMADI MI?', 'GOLLERİ YOLDA MI UNUTTUK?',
    'BU MAÇTA AĞLARLA TANIŞAMADIK!', 'RAKİP GOLÜ BULDU, BİZ ADRESİ ARADIK!',
    'GOL DEFTERİ BUGÜN KAPALI!', 'TABELAYA YAZACAK GOL BULUNAMADI!',
    'SIFIR GOL, ÇOK FAZLA KONUŞMA!', 'GOLÜ SONRAKİ MAÇA BIRAKTIK!',
  ],
  tightLoss: [
    'BİR GOLLE ÜÇ PUAN UÇTU!', 'KIL PAYI KAÇTI, SOHBET UZADI!',
    'TABELA TEK GOLLE CANIMIZI SIKTI!', 'PUAN ELİMİZİN UCUNDAN KAYDI!',
    'YAKINDIK AMA YETMEDİ!', 'BİR GOLÜN HESABI SORULUYOR!',
    'GÜZEL BİR SON İSTEDİK, TABELA KABUL ETMEDİ!', 'BU MAÇTAN ÇIKARILACAK ÇOK ŞAKA VAR!',
    'ÜÇ PUANA BİR GOL KALA!', 'SON DÜDÜKTE KEYİFLER BİRAZ EKSİLDİ!',
  ],
  loss: [
    'ÜÇ PUAN KAÇTI, BAHANELER TAM KADRO!', 'SON DÜDÜK, UZUN TARTIŞMA!',
    'SKOR İSTEDİĞİMİZ GİBİ DEĞİL!', 'BUGÜN PLANLAR TABELAYA UYMADI!',
    'KANKALARIN MAÇ SONU GÜNDEMİ YOĞUN!', 'BU MAÇ BÖYLE BİTMEMELİYDİ!',
    'RAKİP GÜLDÜ, BİZ SONRAKİ MAÇA BAKTIK!', 'TABELA BİZE TERS KÖŞE YAPTI!',
    'PUAN YOK, DERS ÇOK!', 'MAÇ KAYBEDİLDİ, MUHABBET KAZANILDI!',
  ],
};

export function makeEdition(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const goals = number(raw.goals), conceded = number(raw.conceded);
  if (goals === null || conceded === null) return null;
  const id = String(raw.id ?? `${raw.timestamp}-${raw.opponent}-${goals}-${conceded}`).slice(0, 120);
  const opponent = plain(raw.opponent);
  const date = localDate(raw.timestamp);
  const score = `${goals}–${conceded}`;
  const dnf = raw.dnf === true;
  const result = dnf ? 'D' : goals > conceded ? 'G' : goals < conceded ? 'M' : 'B';
  const margin = goals - conceded;
  let pool, category, lead, extra;
  if (dnf) {
    pool = HEADLINES.abandoned; category = 'MAÇ DOSYASI';
    lead = `${opponent} karşılaşması EA kayıtlarında tamamlanmayan maç (DNF) olarak işaretli. Görünen skor: ${score}.`;
    extra = ['EA kaydı kapanmış, tribünde sorular açık kalmış.', 'Yarım kalan skora bir de maç sonu sohbeti eklendi.', 'Düdük eksik olabilir, gazete tam kadro burada.'];
  } else if (margin >= 3) {
    pool = HEADLINES.bigWin; category = 'FARKLI GALİBİYET';
    lead = `Newkankasitle, ${opponent} karşısında ${score} kazandı. Fark ${margin} gole çıktı; skor tabelası gecenin en çalışkan ismi oldu.`;
    extra = ['Bu sonucu ekran görüntüsü olarak saklamakta fayda var.', 'Tribünde tek gündem: Aynısından bir daha!', 'Bu kez skor hakkında konuşmak gerçekten keyifli.', 'Bugünkü sonuç, takım grubunun sabit mesajı olabilir.'];
  } else if (margin > 0 && conceded === 0) {
    pool = HEADLINES.cleanWin; category = 'GOL YEMEDEN GALİBİYET';
    lead = `Newkankasitle, ${opponent} karşısında ${score} kazandı. Bu kez rakip gol bulamadı.`;
    extra = ['Kaleye kilit vurulmuş, üç puan da cebimizde.', 'Güzel skor, tertemiz tabela.', 'Az veya çok, sonuç aynı: Kazanan biziz.'];
  } else if (margin > 0 && goals + conceded >= 5) {
    pool = HEADLINES.goalFestWin; category = 'GOL DÜELLOSU';
    lead = `Newkankasitle, ${opponent} karşısındaki ${score} biten bol gollü mücadeleyi kazandı.`;
    extra = ['Tabelayı takip etmek başlı başına bir spordu.', 'Goller birbirini kovaladı, üç puan bize kaldı.', 'Bir sonraki maç için kalp ritmi kontrolü önerilir.'];
  } else if (margin === 1) {
    pool = HEADLINES.tightWin; category = 'KIL PAYI GALİBİYET';
    lead = `Newkankasitle, ${opponent} karşısında ${score} kazanarak tek gollük farkla üç puanı aldı.`;
    extra = ['Son düdükle rahat bir nefes alındı.', 'Az fark, tam galibiyet.', 'Bir gollük fark da sonuçta farktır.'];
  } else if (margin > 0) {
    pool = HEADLINES.win; category = 'GALİBİYET';
    lead = `Newkankasitle, ${opponent} ile oynadığı maçı ${score} kazandı.`;
    extra = ['Bu sonuç takım sohbetine yeter.', 'Üç puan konuşuyor, gerisi teferruat.', 'Maç bitti, keyif devam ediyor.'];
  } else if (goals === 0 && conceded === 0) {
    pool = HEADLINES.nilDraw; category = 'GOLSÜZ BERABERLİK';
    lead = `Newkankasitle ve ${opponent} arasında oynanan maç ${score} bitti. İki takım da gol bulamadı.`;
    extra = ['Tabelada sıfır var, anlatılacak konu yine çok.', 'Golcülerin mesai günü bir sonraki maça kaldı.', 'Gol olmadı ama maçın bir gazetesi var.'];
  } else if (margin === 0 && goals >= 3) {
    pool = HEADLINES.goalFestDraw; category = 'GOLLÜ BERABERLİK';
    lead = `Newkankasitle ve ${opponent}, ${score} berabere kaldı. İki taraf da bol gol buldu ama kazanan çıkmadı.`;
    extra = ['Tabeladaki rakamlar büyüdü, puanlar değişmedi.', 'Gol çok, puan bir.', 'Bir sonraki maçta bu gollerin yanına bir galibiyet yakışır.'];
  } else if (margin === 0) {
    pool = HEADLINES.draw; category = 'BERABERLİK';
    lead = `Newkankasitle ile ${opponent}, ${score} berabere kaldı.`;
    extra = ['Puanlar bölüşüldü, yorumlar bölüşülmedi.', 'Bu maçın son sözü bir sonraki maçta söylenir.', 'Eşitlik var, sohbet devam.'];
  } else if (margin <= -3) {
    pool = HEADLINES.bigLoss; category = 'AĞIR MAĞLUBİYET';
    lead = `Newkankasitle, ${opponent} karşısında ${score} mağlup oldu. Fark ${-margin} gole ulaştı.`;
    extra = ['Bu sayıyı arşive kaldıralım, gözümüz ileriye baksın.', 'Maç sonu mesajı kısa: Sıradaki maç.', 'Bugün skor tabelasının espri anlayışı bize uymadı.'];
  } else if (goals === 0) {
    pool = HEADLINES.nilLoss; category = 'GOL BULAMADIK';
    lead = `Newkankasitle, ${opponent} karşısında ${score} kaybetti. Takım bu maçta gol bulamadı.`;
    extra = ['Ağları bir sonraki maçta yoklarız.', 'Gol olmayınca manşeti kelimelerle doldurduk.', 'Tabelaya yazılacak ilk golü bekliyoruz.'];
  } else if (margin === -1) {
    pool = HEADLINES.tightLoss; category = 'KIL PAYI MAĞLUBİYET';
    lead = `Newkankasitle, ${opponent} karşısındaki ${score} biten maçtan tek gol farkla mağlup ayrıldı.`;
    extra = ['Bir gollük fark, uzun bir maç sonu değerlendirmesi.', 'Skor yakın, rövanş arzusu büyük.', 'Bir sonraki maçta tek golün önemi unutulmayacak.'];
  } else {
    pool = HEADLINES.loss; category = 'MAĞLUBİYET';
    lead = `Newkankasitle, ${opponent} karşısında ${score} mağlup oldu.`;
    extra = ['Bir sonraki maç yeni bir fırsat.', 'Maç bitti, taktik tartışması yeni başlıyor.', 'Bakalım sonraki manşet ne diyecek.'];
  }
  const title = choose(pool, id);
  const note = choose(extra, id, 'footer');
  const fact = `EA maç kaydı: Newkankasitle ${goals}–${conceded} ${opponent}. ${date}.`;
  return {
    id, date, timestamp: number(raw.timestamp) ?? 0, opponent, goals, conceded, score,
    result, category, title, lead,
    paragraphs: [lead, note, `MAÇIN RAKAMLARI — ${fact}`], dnf,
  };
}

export function makeIssues(matches) {
  if (!Array.isArray(matches)) return [];
  const ids = new Set();
  return matches.map(makeEdition).filter(Boolean)
    .sort((a,b)=>b.timestamp-a.timestamp)
    .filter(issue => { if(ids.has(issue.id)) return false; ids.add(issue.id); return true; })
    .slice(0, 10);
}
