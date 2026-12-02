// KANKA SPOR - free deterministic newsroom engine based only on match-level EA data.
// Keep jokes separate from factual statements: no fabricated scorers, assists, or quotes.
export const TEAM = 'NEWKANKASITLE';

function hash(text) {
  let h = 2166136261;
  for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function choose(variants, id) { return variants[hash(id) % variants.length]; }
function number(n) { if (n === null || n === undefined || n === '') return null; const val = Number(n); return Number.isFinite(val) && val >= 0 ? val : null; }
function localDate(seconds) {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0
    ? new Date(n * 1000).toLocaleDateString('tr-TR', { day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Istanbul' })
    : 'Tarih bilinmiyor';
}
function plain(s) { return typeof s === 'string' ? s.trim().slice(0, 90) || 'Rakip takım' : 'Rakip takım'; }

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
  let title, lead, note, category;
  if (dnf) {
    category='MAÇ DOSYASI';
    title = choose(['MAÇIN PERDESİ ERKEN KAPANDI!', 'MAÇ YARIDA KALDI, KULİS DEVAM EDİYOR!'], id);
    lead = `${opponent} karşılaşması EA kayıtlarında DNF (tamamlanmayan maç) olarak işaretli. Görünen skor: ${score}.`;
    note = 'Bu maçın neden tamamlanmadığına ilişkin doğrulanmış bilgi yok. Kulis muhabbeti şimdilik hükmen askıya alındı.';
  } else if (result==='G' && goals-conceded>=3) {
    category='FARKLI GALİBİYET';
    title = choose([`${opponent.toLocaleUpperCase('tr-TR')} KARŞISINDA GOL YAĞMURU!`, `RAKİBE ${goals} GOLLÜK TARİFE!`, 'SKOR TABELASI MESAİYE KALDI!'], id);
    lead = `Newkankasitle, ${opponent} karşısında ${score} kazandı. Fark ${goals-conceded} gole çıktı; skor tabelası gecenin en çalışkan ismi oldu.`;
    note = 'Hayalî yönetim toplantısının tek gündemi: “Bunu yanlışlıkla mı başardık, tekrarını yapabilecek miyiz?”';
  } else if (result==='G') {
    category='GALİBİYET';
    title = choose(['3 PUAN GELDİ, SOYUNMA ODASI ŞENLENDİ!', 'SON DÜDÜK GELDİ, KANKALARIN KEYFİ YERİNE GELDİ!', 'GALİBİYET VAR, AÇIKLAMA YOK: İŞTE TAM İSTEDİĞİMİZ GİBİ!'], id);
    lead = `Newkankasitle, ${opponent} ile oynadığı maçı ${score} kazandı. Skor konuşuyor, hayalî basın sözcüsü hâlâ cümle arıyor.`;
    note = conceded===0 ? 'Kaleye kilit vurulmuş: rakip gol bulamadı. Anahtarın kimde olduğu kulüp sırrı.' : 'Fark az ama sevinç büyük. Maç sonunda taktik tahtasının üstüne “yeter ki üç puan gelsin” yazıldığı iddia ediliyor (tabii ki şaka).';
  } else if (result==='B') {
    category='BERABERLİK';
    title = choose(['PUANLAR PAYLAŞILDI, MUHABBET PAYLAŞILAMADI!', 'BİRER PUAN, BİN TANE MAÇ SONU YORUMU!', 'BERABERLİK GELDİ: TARTIŞMA UZATMAYA GİTTİ!'], id);
    lead = `Newkankasitle ile ${opponent}, ${score} berabere kaldı. Tabelada eşitlik var; maç sonu şakaları için aynı şeyi söyleyemiyoruz.`;
    note = goals===0 ? 'İki kale de gole kapandı. Kulüp kulislerinde “şut butonu neredeydi?” sorusuna cevap aranıyor.' : 'Herkes puanı bölüştü; hayalî basın toplantısında mikrofon yine el değiştirmedi.';
  } else if (conceded-goals>=3) {
    category='AĞIR MAĞLUBİYET';
    title = choose(['SAVUNMANIN KAPISI BUGÜN AÇIK KALDI!', 'SKOR SERT, SOHBET DAHA SERT!', 'BU MAÇI UNUTMAK İÇİN YENİ MAÇ GEREK!'], id);
    lead = `${opponent} karşısında ${score} kaybettik. ${conceded} gol yenince savunma grubuna hayalî bir “kapı kontrolü” listesi gönderildi.`;
    note = 'Kurgusal teknik heyet mesajı: “Skoru değil, bundan sonra ne yapacağımızı konuşalım. Şaka yapacaksanız sıraya girin.”';
  } else {
    category='MAĞLUBİYET';
    title = choose(['ÜÇ PUAN KAÇTI, BAHANELER TAM KADRO!', 'SON DÜDÜK, UZUN TARTIŞMA!', 'SKOR İSTEDİĞİMİZ GİBİ DEĞİL, ŞAKALAR YERİNDE!'], id);
    lead = `Newkankasitle, ${opponent} karşısında ${score} mağlup oldu. Maç bitti ama hayalî taktik değerlendirmesi yeni başlıyor.`;
    note = goals===0 ? 'Takım tabelayı bu kez değiştiremedi. Espri masasına “golü bir sonraki maça sakladık” açıklaması geldi.' : 'Yakın geçen mücadelenin ardından “bir sonraki maçta işler değişecek” sözü kurgusal kulislerde yeniden gündemde.';
  }
  const fact = `EA maç kaydı: Newkankasitle ${goals}–${conceded} ${opponent}. ${date}.`;
  const paragraphs = [lead, note, `MAÇIN RAKAMLARI — ${fact}`, 'Editör notu: Rakip, skor ve tarih EA verisinden alınır. Mizahi yönetim açıklamaları ve kulisler kurmacadır. EA bu bağlantıda maçın golcülerini veya dakika dakika olaylarını sağlamadığı için oyuncu bazlı özel iddia üretilmez.'];
  return { id, date, timestamp:number(raw.timestamp) ?? 0, opponent, goals, conceded, score, result, category, title, lead, paragraphs, dnf };
}

export function makeIssues(matches) {
  if (!Array.isArray(matches)) return [];
  const ids = new Set();
  return matches.map(makeEdition).filter(Boolean)
    .sort((a,b)=>b.timestamp-a.timestamp)
    .filter(issue => { if(ids.has(issue.id)) return false; ids.add(issue.id); return true; })
    .slice(0, 10);
}
