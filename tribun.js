import {makeMatchPosts,randomQuoteByDate} from './tribun-engine.mjs';
const root=document.getElementById('tribun-akisi');
if(root){
  const els={feed:document.getElementById('tribunFeed'),counter:document.getElementById('tribunCounter'),random:document.getElementById('tribunRandom'),
    status:document.getElementById('tribunStatus'),form:document.getElementById('tribunPostForm'),name:document.getElementById('tribunName'),
    body:document.getElementById('tribunBody'),key:document.getElementById('tribunTeamKey'),send:document.getElementById('tribunSend')};
  let community=[],automated=[],configured=false,openReply=null,posting=false;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localDate=value=>{try{return value?new Date(value).toLocaleDateString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Istanbul'}):'Yeni';}catch{return 'Yeni';}};
  const editorial=[
    {id:'kulis-bahane',author:'KargaFanı',body:'Günün taktik analizi: Maçın kontrolü bizdeydi, kumanda rakipteydi.',type:'editorial'},
    {id:'kulis-fantezi',author:"Silentparadisse'ye Aşığım",body:'Transfer önerim: Asistleri bitirecek bir forvet ve hiç kopmayan bir internet.',type:'editorial'},
  ];
  els.random.textContent=randomQuoteByDate();
  document.getElementById('tribunShuffle').addEventListener('click',()=>{
    const options=[randomQuoteByDate(new Date(Date.now()+86400000)),...editorial.map(x=>x.body),
      'Bir maçta 5 gol atmak kolay. Ses kanalında kimin attığını anlatmak zor.'];
    const choice=options.filter(v=>v!==els.random.textContent);
    els.random.textContent=choice[Math.floor(Math.random()*choice.length)]||options[0];
  });
  function fullList(){
    const comments=community.filter(p=>p.parentId);
    const posts=[...community.filter(p=>!p.parentId),...automated,...editorial].sort((a,b)=>
      (Date.parse(b.createdAt||'')||0)-(Date.parse(a.createdAt||'')||0)).slice(0,12);
    return {posts,comments};
  }
  const fanHandles={
    'KargaFanı':'@karganintribunu',
    "Silentparadisse'ye Aşığım":'@silentsevdalisi',
    'VARdaUyuyan':'@vardauyuyan',
    'PasDilencisi':'@pasdilencisi',
    'KaleArkasındanBiri':'@kalearkasindabiri',
    'GolüGörmeyenGöz':'@golugormeyen',
  };
  const hashName=author=>Array.from(String(author||'')).reduce((a,x)=>(Math.imul(a,31)+x.charCodeAt(0))>>>0,7);
  function accountHandle(author){
    if(fanHandles[author]) return fanHandles[author];
    const latin=String(author||'taraftar').toLowerCase().replace(/ı/g,'i').replace(/ğ/g,'g').replace(/ü/g,'u').replace(/ş/g,'s').replace(/ö/g,'o').replace(/ç/g,'c').replace(/[^a-z0-9_]/g,'').slice(0,25);
    return '@'+(latin||'taraftar');
  }
  function avatar(author, type){
    const initials=Array.from(String(author||'NK')).slice(0,2).join('').toLocaleUpperCase('tr-TR');
    if(type!=='community') {
      const number=hashName(author)%6+1;
      return `<img class="kt-avatar kt-avatar-photo" src="./player-${number}.jpg" alt="" loading="lazy" />`;
    }
    const color=hashName(author)%5;
    return `<span class="kt-avatar kt-avatar-person kt-avatar-shade-${color}" aria-hidden="true">${esc(initials)}</span>`;
  }
  function render(){
    const {posts,comments}=fullList();
    els.counter.textContent=`${posts.length} paylaşım · ${comments.length} yorum`;
    els.feed.innerHTML=posts.map((p,i)=>{
      const replies=comments.filter(c=>c.parentId===p.id).sort((a,b)=>Date.parse(a.createdAt||'')-Date.parse(b.createdAt||''));
      const showReply=(openReply===p.id);
      const label=p.type==='match'?'MAÇ SONU':p.type==='editorial'?'TRİBÜN HESABI':'TAKIM PAYLAŞIMI';
      return `<article class="k-tweet ${i===0?'pinned':''}" data-post-id="${esc(p.id)}">`+
       `<div class="kt-layout"><div class="kt-avatar-slot">${avatar(p.author,p.type)}</div><div class="kt-content">`+
       `<div class="kt-header"><div class="kt-author"><strong>${esc(p.author)}</strong><small>${esc(accountHandle(p.author))}</small></div><time class="kt-date">${esc(localDate(p.createdAt))}</time></div>`+
       `<div class="kt-type">${label}</div><p class="kt-body">${esc(p.body)}</p>`+
       `<div class="kt-actions"><button type="button" data-reply-to="${esc(p.id)}" aria-expanded="${showReply}">◌ <b>${replies.length}</b> Yorum</button>`+
       `<button type="button" data-share-id="${esc(p.id)}">↗ Paylaş</button><span>${p.type==='community'?'15 GÜN AKIŞTA':'KANKA FAN KULÜBÜ'}</span></div>`+
       `<div class="kt-replies" ${showReply?'':'hidden'}>${replies.slice(-15).map(c=>`<div class="kt-reply"><span class="kt-reply-avatar">${esc(Array.from(String(c.author||'K')).slice(0,1).join('').toLocaleUpperCase('tr-TR'))}</span><div><strong>${esc(c.author)}</strong><p>${esc(c.body)}</p></div></div>`).join('')}`+
       `<form class="kt-reply-form" data-reply-form="${esc(p.id)}"><input name="replyBody" required minlength="3" maxlength="240" placeholder="Yorumunu yaz…" aria-label="Yorumun"/><button type="submit">GÖNDER ↗</button></form></div></div></div></article>`;
    }).join('');
  }
  function status(message,kind='info'){
    els.status.textContent=message;
    els.status.dataset.kind=kind;
  }
  async function load(){
    try{
      const response=await fetch('/api/tribun',{cache:'no-store'});
      const body=await response.json();
      if(!response.ok||!body.ok) throw Error(body?.message||'Tribün akışı alınamadı.');
      community=Array.isArray(body.posts)?body.posts.filter(p=>p&&p.id&&typeof p.body==='string'):[];
      configured=!!body.configured;
      if(!configured) status('Canlı paylaşımları açmak için Cloudflare D1 bağlantısı gerekiyor.','info');
      else status('Paylaşım ve yorumlar açık. Takım şifresiyle yazabilirsin.','ok');
    }catch(e){status('Tribün akışına şu anda ulaşılamıyor.','warn');}
    render();
  }
  async function submit({author,body,parentId}){
    if(posting) return;
    if(!configured){status('Önce Cloudflare D1 kurulumunu tamamlamalısın.','warn');return;}
    if(!els.key.value){status('Takım şifresini yazmalısın.','warn');els.key.focus();return;}
    posting=true;els.send.disabled=true;status('Gönderiliyor…');
    try{
      const response=await fetch('/api/tribun',{method:'POST',headers:{'Content-Type':'application/json','X-Team-Key':els.key.value},body:JSON.stringify({author,body,parentId})});
      const payload=await response.json();
      if(!response.ok||!payload.ok) throw Error(payload.message||'Mesaj gönderilemedi.');
      community.unshift(payload.post);
      if(parentId) openReply=parentId;
      if(!parentId) els.body.value='';
      status('Paylaşım yayınlandı! 15 gün boyunca görünür.','ok');
      render();
      return true;
    }catch(e){status(e.message||'Mesaj kaydedilemedi.','warn');return false;}
    finally{posting=false;els.send.disabled=false;}
  }
  els.form.addEventListener('submit',async event=>{
    event.preventDefault();
    const author=els.name.value.trim(),body=els.body.value.trim();
    if(!author||!body)return;
    await submit({author,body,parentId:null});
  });
  els.feed.addEventListener('click',event=>{
    const share=event.target.closest('[data-share-id]');
    if(share){
      const post=fullList().posts.find(p=>p.id===share.dataset.shareId);
      if(post){
        const content=`${post.author}: ${post.body}\nhttps://newkankasitler.pages.dev/#tribun-akisi`;
        if(navigator.clipboard && navigator.clipboard.writeText){
          navigator.clipboard.writeText(content).then(()=>status('Paylaşım metni kopyalandı.','ok')).catch(()=>window.prompt('Paylaşım metnini kopyala:',content));
        }else window.prompt('Paylaşım metnini kopyala:',content);
      }
      return;
    }
    const button=event.target.closest('[data-reply-to]');
    if(!button)return;
    openReply=openReply===button.dataset.replyTo?null:button.dataset.replyTo;
    render();
  });
  els.feed.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-reply-form]');
    if(!form)return;
    event.preventDefault();
    const name=els.name.value.trim();
    if(!name){status('Yorum için “Rumuzun” alanını doldur.','warn');els.name.focus();return;}
    const input=form.querySelector('[name="replyBody"]');
    const body=input?.value.trim();
    if(!body)return;
    await submit({author:name,body,parentId:form.dataset.replyForm});
  });
  window.addEventListener('newkanka:club-data',event=>{
    automated=makeMatchPosts(event.detail.snapshot?.matches);
    render();
  });
  if(window.__newkankaClubSnapshot){automated=makeMatchPosts(window.__newkankaClubSnapshot.snapshot?.matches);}
  if(location.protocol==='file:'&&!automated.length){
    automated=makeMatchPosts([
      {id:'226694270580497',opponent:'tembel fc',goals:5,conceded:0,timestamp:1796164938},
      {id:'226768086680472',opponent:'BL U20',goals:0,conceded:5,timestamp:1796163831},
    ]);
    status('HTML önizlemesi. Canlı paylaşımlar Cloudflare üzerinde çalışır.');
  } else load();
  render();
}
