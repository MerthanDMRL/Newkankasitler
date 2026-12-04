/* Kanka Akisi: match-linked fan accounts and defensive input validation. */
export const MAX_POST_CHARS = 240;
export const MAX_NAME_CHARS = 32;
const slogans = [
  'VAR odası görüntüleri inceledi: bahaneler yine ofsaytta!',
  'Kaptan konuşmaya başladı, takım toplantısı uzatma dakikalarına girdi.',
  'Takımın gizli taktiği açıklandı: önce kahkaha, sonra pas.',
  'Forvet hattında kriz yok, sadece gol atmaya vakit bulunamıyor.'
];
// Every auto-generated match reaction comes from a clearly fan-style handle;
// real players/coaches are never falsely quoted as the post author.
export const FAN_ACCOUNTS = [
  'KargaFanı',
  "Silentparadisse'ye Aşığım",
  'VARdaUyuyan',
  'GolüGörmeyenGöz',
  'PasDilencisi',
  'KaleArkasındanBiri',
  'TribündeTekBaşına',
  'OfsaytınYeğeni'
];
function simpleHash(input) {
  let n=2166136261;
  for (const ch of String(input)) n=Math.imul(n ^ ch.charCodeAt(0), 16777619)>>>0;
  return n>>>0;
}
export function randomQuoteByDate(date = new Date()) {
  const day = Number.isFinite(date.getTime()) ? date.toISOString().slice(0,10): '2026-12-03';
  return slogans[simpleHash(day) % slogans.length];
}
export function makeMatchPosts(matches=[]) {
  if (!Array.isArray(matches)) return [];
  return matches.slice(0,3).filter(m => m && /^[0-9A-Za-z_-]{1,60}$/.test(String(m.id??'')) &&
    Number.isInteger(m.goals) && m.goals>=0 && Number.isInteger(m.conceded) && m.conceded>=0).map(m => {
      const score = `${m.goals}-${m.conceded}`;
      const opponent=String(m.opponent||'rakibimiz').slice(0,70);
      let text;
      if (m.goals > m.conceded) {
        const jokes = [
          `${opponent} karşısında ${score}! Gol sevincinden sessiz odadakiler bile tribüne döndü.`,
          `${score} kazandık! Soyunma odasının ortak sorusu: “Bu taktiği yanlışlıkla mı bulduk?”`
        ];
        text=jokes[simpleHash(m.id)%jokes.length];
      } else if(m.goals < m.conceded) {
        const jokes = [
          `${opponent} maçında skor ${score}. Bahane komitesi olağanüstü toplantıya çağrıldı.`,
          `${score} bitti. İlk beş dakika iyiydi, sonra maç başladı.`
        ];
        text=jokes[simpleHash(m.id)%jokes.length];
      } else {
        text=`${opponent} maçında ${score}. Beraberlik geldi; tartışma hâlâ sürüyor: Kazandığımız puan mı, kaybettiğimiz şakalar mı?`;
      }
      const dt=Number(m.timestamp);
      return {
        id:`match-${m.id}`,
        author:FAN_ACCOUNTS[simpleHash(`fan:${m.id}`)%FAN_ACCOUNTS.length],
        body:text,
        type:'match',
        createdAt:Number.isFinite(dt) && dt>0 ? new Date(dt*1000).toISOString():null,
      };
    });
}
export function validatePost(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {ok:false,message:'Geçersiz paylaşım.'};
  const author=typeof data.author==='string'?data.author.trim():'';
  const body=typeof data.body==='string'?data.body.trim():'';
  const parentId=typeof data.parentId==='string' ? data.parentId.trim() : null;
  if ([...author].length < 2 || [...author].length > MAX_NAME_CHARS || /[<>\u0000-\u001F\u007F]/u.test(author)) return {ok:false,message:'Rumuz 2-32 karakter olmalı.'};
  if ([...body].length < 3 || [...body].length>MAX_POST_CHARS || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(body)) return {ok:false,message:'Mesaj 3-240 karakter olmalı.'};
  if (parentId && !/^(match-[A-Za-z0-9_-]{1,60}|kulis-(?:bahane|fantezi)|p_[0-9a-f-]{36})$/.test(parentId)) return {ok:false,message:'Yorum bağlantısı geçersiz.'};
  return {ok:true,author,body,parentId:parentId||null};
}
